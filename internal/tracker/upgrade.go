package tracker

import (
	"database/sql"
	"embed"
	"fmt"
	"strconv"

	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
)

//go:embed schema/*.sql
var scripts embed.FS

// Numbered files are append-only. Reject gaps and duplicate versions
// before opening a board.
var upgrades = migrations()

func migrations() []func(query) {
	entries, err := scripts.ReadDir("schema")
	storage.Must(err)
	steps := make([]func(query), 0, len(entries))
	for i, entry := range entries {
		v := i + 1
		name := entry.Name()
		if len(name) < 5 || name[:4] != fmt.Sprintf("%03d_", v) {
			panic("non-consecutive schema step: " + name)
		}
		sql, err := scripts.ReadFile("schema/" + name)
		storage.Must(err)
		steps = append(steps, func(q query) {
			q.Run(string(sql))
			switch v {
			case 3:
				reminders.MigrateChannelTargets(q.Tx)
			case 5:
				q.backfill()
			}
		})
	}
	return steps
}

// Database centralizes the schema used for live files and snapshots.
var Database = storage.Schema{Version: len(upgrades), Upgrade: upgrade}

func upgrade(db *sql.DB, current int) error {
	if current == len(upgrades) {
		return nil
	}
	_, err := transaction(db, func(q query) any {
		for i := current; i < len(upgrades); i++ {
			upgrades[i](q)
			q.Run("PRAGMA user_version=" + strconv.Itoa(i+1))
		}
		return nil
	})
	return err
}
