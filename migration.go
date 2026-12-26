package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/Question406/questcounter/migration"
)

var columns = migration.Columns

type snapshot struct {
	Format string
	Tables map[string][]row
}

func ingest(db *sql.DB, input io.Reader) (any, error) {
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
	return transaction(db, func(q query) any {
		require(q.number("SELECT count(*) FROM project") == 0, 409, "import requires empty database")
		stats := row{}
		for _, spec := range strings.Split(strings.TrimSpace(columns), "\n") {
			table, names, _ := strings.Cut(spec, " ")
			keys := strings.Split(names, ",")
			rows, ok := data.Tables[table]
			require(ok && rows != nil, 422, "missing table "+table)
			placeholders := strings.TrimRight(strings.Repeat("?,", len(keys)), ",")
			if table == "task" {
				names += ",position"
				placeholders += ",?"
			}
			stmt := "INSERT INTO " + table + "(" + names + ") VALUES(" + placeholders + ")"
			for _, r := range rows {
				values := []any{}
				require(len(r) == len(keys), 422, "column count "+table)
				for _, k := range keys {
					v, ok := r[k]
					require(ok, 422, "missing "+k)
					if n, ok := v.(json.Number); ok {
						var e error
						v, e = n.Int64()
						check(e)
						r[k] = v
					}
					values = append(values, v)
				}
				require(r.num("id") > 0, 422, "invalid ID")
				if table == "task" {
					values = append(values, r["sort_order"])
				}
				q.exec(stmt, values...)
				// Read every column back by original primary key, including association endpoints.
				stored := q.one("SELECT "+names+" FROM "+table+" WHERE id=?", r["id"])
				for _, k := range keys {
					require(stored[camel(k)] == r[k], 422, "mismatch "+table+"."+k)
				}
			}
			require(q.number("SELECT count(*) FROM "+table) == int64(len(rows)), 422, "count "+table)
			stats[table] = len(rows)
		}
		require(len(stats) == len(data.Tables), 422, "unexpected table")
		require(q.number("SELECT count(*) FROM task_dependency d JOIN task t ON t.id=d.task_id JOIN task p ON p.id=d.depends_on_task_id WHERE t.project_id<>p.project_id") == 0, 422, "cross-project dependency")
		require(q.number("SELECT count(*) FROM project_knowledge k JOIN task t ON k.source_task_id=t.id WHERE k.project_id<>t.project_id") == 0, 422, "cross-project knowledge")
		require(q.number("SELECT count(*) FROM task t JOIN task_block_event b ON t.current_block_event_id=b.id WHERE t.id<>b.task_id") == 0, 422, "invalid block")
		require(len(q.rows("PRAGMA foreign_key_check")) == 0, 422, "foreign key mismatch")
		q.backfill()
		q.exec("UPDATE task SET planned_owner=coalesce(assignee,'') WHERE status='TODO'")
		return stats
	})
}
func verifyDB(db *sql.DB) error {
	var result string
	if err := db.QueryRow("PRAGMA integrity_check").Scan(&result); err != nil {
		return err
	}
	if result != "ok" {
		return fmt.Errorf("integrity check: %s", result)
	}
	var count int
	if err := db.QueryRow("SELECT count(*) FROM pragma_foreign_key_check").Scan(&count); err != nil {
		return err
	}
	if count != 0 {
		return fmt.Errorf("%d invalid references", count)
	}
	return nil
}

// VACUUM INTO reads a consistent SQLite snapshot including committed WAL pages.
// Publish by hard-link so an existing file can never be replaced.
func copyDB(src, dst string) error {
	db, err := openDB(src, false)
	if err != nil {
		return err
	}
	defer db.Close()
	tmp, err := os.CreateTemp(filepath.Dir(dst), ".snapshot-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	if err = tmp.Close(); err != nil {
		return err
	}
	if _, err = db.Exec("VACUUM INTO ?", name); err != nil {
		return err
	}
	copied, err := openDB(name, false)
	if err != nil {
		return err
	}
	err = verifyDB(copied)
	copied.Close()
	if err != nil {
		return err
	}
	f, err := os.OpenFile(name, os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	err = f.Sync()
	f.Close()
	if err != nil {
		return err
	}
	return os.Link(name, dst)
}
