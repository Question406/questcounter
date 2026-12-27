package schema

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
	"github.com/Question406/questcounter/migration"
)

type snapshot struct {
	Format string
	Tables map[string][]storage.Row
}

// Import validates and copies a snapshot into an empty board.
func Import(db *sql.DB, input io.Reader) (storage.Row, error) {
	var data snapshot
	dec := json.NewDecoder(input)
	dec.UseNumber()
	dec.DisallowUnknownFields()
	if err := dec.Decode(&data); err != nil {
		return nil, err
	}
	if data.Format != "tracker-h2-v1" || dec.Decode(new(any)) != io.EOF {
		return nil, fmt.Errorf("invalid export format")
	}
	return storage.Transact(context.Background(), db, func(q storage.Tx) storage.Row {
		validation.Require(q.Number("SELECT count(*) FROM project") == 0, 409, "import requires empty database")
		stats := storage.Row{}
		for _, spec := range strings.Split(strings.TrimSpace(migration.Columns), "\n") {
			table, names, _ := strings.Cut(spec, " ")
			keys := strings.Split(names, ",")
			rows, ok := data.Tables[table]
			validation.Require(ok && rows != nil, 422, "missing table "+table)
			placeholders := strings.TrimRight(strings.Repeat("?,", len(keys)), ",")
			if table == "task" {
				names += ",position"
				placeholders += ",?"
			}
			stmt := "INSERT INTO " + table + "(" + names + ") VALUES(" + placeholders + ")"
			for _, r := range rows {
				values := []any{}
				validation.Require(len(r) == len(keys), 422, "column count "+table)
				for _, k := range keys {
					v, ok := r[k]
					validation.Require(ok, 422, "missing "+k)
					if n, ok := v.(json.Number); ok {
						var e error
						v, e = n.Int64()
						storage.Must(e)
						r[k] = v
					}
					values = append(values, v)
				}
				validation.Require(r.Num("id") > 0, 422, "invalid ID")
				if table == "task" {
					values = append(values, r["sort_order"])
				}
				q.Run(stmt, values...)
				// Read every column back by original primary key, including association endpoints.
				stored := q.One("SELECT "+names+" FROM "+table+" WHERE id=?", r["id"])
				for _, k := range keys {
					validation.Require(stored[storage.ColumnName(k)] == r[k], 422, "mismatch "+table+"."+k)
				}
			}
			validation.Require(q.Number("SELECT count(*) FROM "+table) == int64(len(rows)), 422, "count "+table)
			stats[table] = len(rows)
		}
		validation.Require(len(stats) == len(data.Tables), 422, "unexpected table")
		validation.Require(q.Number("SELECT count(*) FROM task_dependency d JOIN task t ON t.id=d.task_id JOIN task p ON p.id=d.depends_on_task_id WHERE t.project_id<>p.project_id") == 0, 422, "cross-project dependency")
		validation.Require(q.Number("SELECT count(*) FROM project_knowledge k JOIN task t ON k.source_task_id=t.id WHERE k.project_id<>t.project_id") == 0, 422, "cross-project knowledge")
		validation.Require(q.Number("SELECT count(*) FROM task t JOIN task_block_event b ON t.current_block_event_id=b.id WHERE t.id<>b.task_id") == 0, 422, "invalid block")
		validation.Require(len(q.Rows("PRAGMA foreign_key_check")) == 0, 422, "foreign key mismatch")
		backfill(q)
		q.Run("UPDATE task SET planned_owner=coalesce(assignee,'') WHERE status='TODO'")
		return stats
	})
}
