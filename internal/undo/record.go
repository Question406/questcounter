// Package undo records reversible changes in a connection-local SQLite journal.
package undo

import (
	"crypto/rand"
	"fmt"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

// TEMP triggers capture only rows actually touched by this transaction,
// including indirect changes to ordering and relative reminder schedules.
func tuple(fields []string, prefix string) string {
	return "json_array(" + prefix + strings.Join(fields, ","+prefix) + ")"
}

// Record runs apply exactly once in the current transaction. It attaches
// a ticket to the result only when this session can safely undo the changes.
func Record(q storage.Tx, op string, a command.Input, session string, apply func() storage.Row) storage.Row {
	tables := tablesFor(op)
	if session == "" || len(session) > 100 || tables == "" {
		return apply()
	}
	if op == "move_task" && q.One("SELECT status FROM task WHERE id=?", a.TaskID)["status"] != a.Status {
		return apply()
	}
	q.Run(`CREATE TEMP TABLE IF NOT EXISTS reversals(
 seq INTEGER PRIMARY KEY, client TEXT, ticket TEXT, tbl TEXT, rid INTEGER, prior TEXT, applied TEXT, created INTEGER DEFAULT(unixepoch()),
 UNIQUE(ticket,tbl,rid))`)
	q.Run("DELETE FROM reversals WHERE created<unixepoch()-3600 OR ticket IN (SELECT ticket FROM reversals GROUP BY ticket ORDER BY max(seq) DESC LIMIT -1 OFFSET 99)")
	key := rand.Text()
	client, ticket := storage.Fingerprint(session), storage.Fingerprint(key)
	for _, table := range strings.Fields(tables) {
		fields := strings.Fields(fieldsByTable[table])
		for _, event := range []string{"INSERT", "UPDATE", "DELETE"} {
			id, old, next := "NEW."+fields[0], tuple(fields, "OLD."), tuple(fields, "NEW.")
			if event == "INSERT" {
				old = "NULL"
			}
			if event == "DELETE" {
				next, id = "NULL", "OLD."+fields[0]
			}
			// Identifiers come exclusively from fieldsByTable, values are hex digests.
			q.Run(fmt.Sprintf(`CREATE TEMP TRIGGER watch_%s_%s AFTER %s ON main.%s BEGIN
   INSERT INTO reversals(client,ticket,tbl,rid,prior,applied) VALUES('%s','%s','%s',%s,%s,%s)
   ON CONFLICT(ticket,tbl,rid) DO UPDATE SET applied=excluded.applied; END`, table, event, event, table, client, ticket, table, id, old, next))
		}
	}
	out := apply()
	for _, table := range strings.Fields(tables) {
		for _, event := range []string{"INSERT", "UPDATE", "DELETE"} {
			q.Run("DROP TRIGGER temp.watch_" + table + "_" + event)
		}
	}
	q.Run("DELETE FROM reversals WHERE ticket=? AND prior IS applied", ticket)
	// Never offer to revive a cancelled delivery or store legacy webhook URLs.
	if q.Number(`SELECT count(*) FROM reversals WHERE ticket=? AND (
 (tbl='delivery' AND json_extract(prior,'$[1]') IS NOT json_extract(applied,'$[1]')) OR
 (tbl='rule' AND (instr(prior,'"webhooks"') OR instr(applied,'"webhooks"'))))`, ticket) > 0 {
		q.Run("DELETE FROM reversals WHERE ticket=?", ticket)
	}
	if q.Number("SELECT count(*) FROM reversals WHERE ticket=?", ticket) > 0 {
		out["undoKey"] = key
	}
	return out
}
