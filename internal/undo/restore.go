package undo

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tasks"
	"github.com/Question406/questcounter/internal/validation"
)

func currentTuple(q storage.Tx, table string, fields []string, id int64) string {
	items := q.Rows("SELECT "+tuple(fields, "")+" AS value FROM "+table+" WHERE "+fields[0]+"=?", id)
	if len(items) == 0 {
		return ""
	}
	return items[0].Str("value")
}

// Reverse validates every row before restoring a session's previous edit.
// A conflict rolls back the entire operation, including any changes to the journal.
func Reverse(q storage.Tx, session, key string) storage.Row {
	validation.Require(session != "" && key != "" && q.Number("SELECT count(*) FROM sqlite_temp_master WHERE name='reversals'") == 1, 409, "undoExpired")
	changes := q.Rows("SELECT * FROM reversals WHERE ticket=? AND client=? AND created>=unixepoch()-3600 ORDER BY seq DESC", storage.Fingerprint(key), storage.Fingerprint(session))
	validation.Require(len(changes) > 0, 409, "undoExpired")
	// Validate the entire write set before changing any row. This catches edits
	// from other devices and also a scheduler advancing a reminder cursor.
	for _, c := range changes {
		tbl := c.Str("tbl")
		fields := strings.Fields(fieldsByTable[tbl])
		validation.Require(currentTuple(q, tbl, fields, c.Num("rid")) == c.Str("applied"), 409, "conflict")
		if slices.Contains(fields, "project_id") {
			var body []any
			image := c.Str("applied")
			if image == "" {
				image = c.Str("prior")
			}
			storage.Must(json.Unmarshal([]byte(image), &body))
			validation.Require(q.One("SELECT status FROM project WHERE id=?", int64(body[1].(float64)))["status"] == "ACTIVE", 409, "archived")
		}
	}
	for _, c := range changes {
		reverseRow(q, c)
	}
	for _, c := range changes {
		if c["tbl"] == "rule" && c["prior"] != nil {
			// Do not replay a past occurrence, or detach it from a newer deadline.
			r := q.One("SELECT * FROM rule WHERE id=?", c["rid"])
			if r.Num("enabled") == 1 && r["nextAt"] != nil {
				validation.Require(r.Num("nextAt") > q.Number("SELECT unixepoch()"), 409, "conflict")
				s := reminders.DecodeRule(r.Str("spec"))
				if s.TaskID != 0 {
					t := q.One("SELECT * FROM task WHERE id=?", s.TaskID)
					validation.Require(t.Num("cancelled") == 0 && t["status"] != "DONE" && t.Str("due") != "", 409, "conflict")
					original := s.FirstAt
					s.Relative(t.Str("due"))
					validation.Require(original == s.FirstAt, 409, "conflict")
				}
			}
		}
		if c["tbl"] == "task_dependency" && c["prior"] != nil {
			validation.Require(q.Number(`WITH RECURSIVE upstream(id) AS (
 SELECT depends_on_task_id FROM task_dependency WHERE id=? UNION
 SELECT d.depends_on_task_id FROM task_dependency d JOIN upstream u ON d.task_id=u.id)
 SELECT count(*) FROM upstream u JOIN task t ON t.id=u.id WHERE t.cancelled=1 OR u.id=(SELECT task_id FROM task_dependency WHERE id=?)`, c["rid"], c["rid"]) == 0, 409, "conflict")
		}
	}
	q.Run("DELETE FROM reversals WHERE ticket=?", storage.Fingerprint(key))
	return storage.Row{"ok": true}
}

func reverseRow(q storage.Tx, c storage.Row) {
	tbl, id := c.Str("tbl"), c.Num("rid")
	fields := strings.Fields(fieldsByTable[tbl])
	prior := c.Str("prior")
	if prior == "" {
		switch tbl {
		case "task":
			tasks.Board{Tx: q}.UndoCreation(id)
		case "project":
			for _, child := range []string{"task", "rule", "project_knowledge", "experiment", "saved_view", "resource"} {
				validation.Require(q.Number("SELECT count(*) FROM "+child+" WHERE project_id=?", id) == 0, 409, "conflict")
			}
			q.Run("UPDATE project SET status='ARCHIVED',version=version+1 WHERE id=?", id)
		case "rule":
			q.Run("UPDATE rule SET enabled=0,archived=1,next_at=NULL,version=version+1 WHERE id=?", id)
		case "experiment":
			q.Run("UPDATE experiment SET archived=1,version=version+1 WHERE id=?", id)
		case "project_knowledge":
			q.Run("UPDATE project_knowledge SET status='DEPRECATED',revision=revision+1 WHERE id=?", id)
		default:
			q.Run("DELETE FROM "+tbl+" WHERE "+fields[0]+"=?", id)
		}
		return
	}
	if tbl == "experiment" {
		latest := q.One("SELECT * FROM experiment WHERE id=?", id)
		q.Run("INSERT INTO experiment_revision VALUES(?,?,?)", id, latest["version"], storage.JSON(latest))
	}
	if tbl == "task" {
		// A later dependency or deadline reminder is outside the original edit.
		validation.Require(q.Number(`SELECT count(*) FROM task_dependency WHERE depends_on_task_id=? AND json_extract(?,'$[11]')=1`, id, prior) == 0, 409, "conflict")
		validation.Require(q.Number(`SELECT count(*) FROM rule WHERE archived=0 AND json_extract(spec,'$.taskId')=?
   AND (json_extract(?,'$[8]') IS NOT (SELECT due FROM task WHERE id=?) OR json_extract(?,'$[11]')=1)
   AND id NOT IN (SELECT rid FROM reversals WHERE ticket=? AND tbl='rule')`, id, prior, id, prior, c["ticket"]) == 0, 409, "conflict")
	}

	var set, values []string
	for n, f := range fields {
		value := fmt.Sprintf("json_extract(?1,'$[%d]')", n)
		if f == "revision" || f == "version" {
			if c["applied"] == nil {
				value += "+1"
			} else {
				value = f + "+1"
			}
		}
		if f == "updated_at" {
			value = "?2"
		}
		values = append(values, value)
		if n > 0 {
			set = append(set, f+"="+value)
		}
	}
	if c["applied"] == nil {
		q.Run("INSERT INTO "+tbl+"("+strings.Join(fields, ",")+") VALUES("+strings.Join(values, ",")+")", prior, storage.Now())
	} else {
		q.Run("UPDATE "+tbl+" SET "+strings.Join(set, ",")+" WHERE "+fields[0]+"=?3", prior, storage.Now(), id)
	}
	if tbl == "task" {
		tasks.Board{Tx: q}.RecordUndo(id)
	}
	// Rebase only this tab's exact prior image, preserving monotonic versions.
	q.Run(`UPDATE reversals SET applied=? WHERE seq=(SELECT max(seq) FROM reversals WHERE client=? AND tbl=? AND rid=? AND seq<? AND applied=?)`,
		currentTuple(q, tbl, fields, id), c["client"], tbl, id, c["seq"], prior)
}
