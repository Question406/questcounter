// Package schema defines versioned board storage and data migrations.
package schema

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"strconv"

	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

//go:embed migrations/*.sql
var scripts embed.FS

// Numbered files are append-only. Reject gaps and duplicate versions
// before opening a board.
var upgrades = migrations()

func migrations() []func(storage.Tx) {
	entries, err := scripts.ReadDir("migrations")
	storage.Must(err)
	steps := make([]func(storage.Tx), 0, len(entries))
	for i, entry := range entries {
		v := i + 1
		name := entry.Name()
		if len(name) < 5 || name[:4] != fmt.Sprintf("%03d_", v) {
			panic("non-consecutive schema step: " + name)
		}
		sql, err := scripts.ReadFile("migrations/" + name)
		storage.Must(err)
		steps = append(steps, func(q storage.Tx) {
			q.Run(string(sql))
			switch v {
			case 3:
				reminders.MigrateChannelTargets(q)
			case 5:
				backfill(q)
			}
		})
	}
	return steps
}

// Board centralizes the schema used for live files and snapshots.
var Board = storage.Schema{Version: len(upgrades), Upgrade: upgrade}

func upgrade(db *sql.DB, current int) error {
	if current == len(upgrades) {
		return nil
	}
	_, err := storage.Transact(context.Background(), db, func(q storage.Tx) any {
		for i := current; i < len(upgrades); i++ {
			upgrades[i](q)
			q.Run("PRAGMA user_version=" + strconv.Itoa(i+1))
		}
		return nil
	})
	return err
}

func backfill(q storage.Tx) {
	for _, n := range q.Rows("SELECT id,title FROM project_knowledge WHERE kind='CONVENTION' AND progress_date=''") {
		if d := validation.ProgressDate(n.Str("title")); d != "" {
			q.Run("UPDATE project_knowledge SET progress_date=? WHERE id=?", d, n["id"])
		}
	}
}
