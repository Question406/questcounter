package tracker

import (
	"crypto/rand"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Only explicit columns participate. Credentials, workflow transitions,
// evidence, outbound sends and publication are never rewound. The journal
// lives on the server's single SQLite connection and expires on restart.
var undoFields = map[string]string{
	"task":              "id project_id title description category sort_order position assignee due status planned_owner cancelled plan_date day_pinned day_order version updated_at",
	"check_item":        "id task_id title checked",
	"task_dependency":   "id task_id depends_on_task_id created_at",
	"project":           "id name normalized_name description status version",
	"rule":              "id project_id title spec enabled next_at suspended archived version",
	"task_alert":        "rule_id task_id person subject follow_at closed",
	"delivery":          "id status attempts seen snooze_until",
	"resource":          "id project_id name kind url pinned version updated_at",
	"saved_view":        "id project_id name filter version",
	"project_knowledge": "id project_id kind title content source_task_id progress_date review_date supersedes status revision",
	"experiment":        "id project_id source_task_id title day hypothesis configuration baseline metrics criteria results gpu gpu_hours wandb conclusion next_step archived version updated_at",
	"weekly_draft":      "id scope end_day content version updated_at",
}

func undoTables(op string) string {
	switch op {
	case "update_project", "create_project":
		return "project"
	case "save_view", "delete_view":
		return "saved_view"
	case "save_experiment", "archive_experiment":
		return "experiment"
	case "save_resource", "delete_resource":
		return "resource"
	case "save_weekly":
		return "weekly_draft"
	case "submit_knowledge_draft", "update_draft":
		return "project_knowledge"
	case "read_all", "read_delivery", "snooze":
		return "delivery"
	case "save_rule", "rule_state":
		return "rule delivery"
	case "save_check_item", "delete_check_item":
		return "task check_item"
	case "plan_task", "prioritize_task", "move_task":
		return "task"
	case "create_tasks", "set_task_dependencies":
		return "task task_dependency"
	case "quick_add", "batch_tasks", "update_task_details", "restore_task", "cancel_task", "save_followup", "resolve_followup":
		return "task task_dependency rule task_alert delivery"
	}
	return ""
}

// TEMP triggers capture only rows actually touched by this transaction,
// including indirect changes to ordering and relative reminder schedules.
func tuple(fields []string, prefix string) string {
	return "json_array(" + prefix + strings.Join(fields, ","+prefix) + ")"
}

func (q query) withUndo(op string, a command.Input, session string) storage.Row {
	tables := undoTables(op)
	if session == "" || len(session) > 100 || tables == "" {
		return q.command(op, a)
	}
	if op == "move_task" && q.One("SELECT status FROM task WHERE id=?", a.TaskID)["status"] != a.Status {
		return q.command(op, a)
	}
	q.Run(`CREATE TEMP TABLE IF NOT EXISTS reversals(
 seq INTEGER PRIMARY KEY, client TEXT, ticket TEXT, tbl TEXT, rid INTEGER, prior TEXT, applied TEXT, created INTEGER DEFAULT(unixepoch()),
 UNIQUE(ticket,tbl,rid))`)
	q.Run("DELETE FROM reversals WHERE created<unixepoch()-3600 OR ticket IN (SELECT ticket FROM reversals GROUP BY ticket ORDER BY max(seq) DESC LIMIT -1 OFFSET 99)")
	key := rand.Text()
	client, ticket := hash(session), hash(key)
	for _, table := range strings.Fields(tables) {
		fields := strings.Fields(undoFields[table])
		for _, event := range []string{"INSERT", "UPDATE", "DELETE"} {
			id, old, next := "NEW."+fields[0], tuple(fields, "OLD."), tuple(fields, "NEW.")
			if event == "INSERT" {
				old = "NULL"
			}
			if event == "DELETE" {
				next, id = "NULL", "OLD."+fields[0]
			}
			// Identifiers come exclusively from undoFields, values are hex digests.
			q.Run(fmt.Sprintf(`CREATE TEMP TRIGGER watch_%s_%s AFTER %s ON main.%s BEGIN
   INSERT INTO reversals(client,ticket,tbl,rid,prior,applied) VALUES('%s','%s','%s',%s,%s,%s)
   ON CONFLICT(ticket,tbl,rid) DO UPDATE SET applied=excluded.applied; END`, table, event, event, table, client, ticket, table, id, old, next))
		}
	}
	out := q.command(op, a)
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

func (q query) currentTuple(table string, fields []string, id int64) string {
	items := q.Rows("SELECT "+tuple(fields, "")+" AS value FROM "+table+" WHERE "+fields[0]+"=?", id)
	if len(items) == 0 {
		return ""
	}
	return items[0].Str("value")
}

func (q query) undo(session, key string) storage.Row {
	validation.Require(session != "" && key != "" && q.Number("SELECT count(*) FROM sqlite_temp_master WHERE name='reversals'") == 1, 409, "undoExpired")
	changes := q.Rows("SELECT * FROM reversals WHERE ticket=? AND client=? AND created>=unixepoch()-3600 ORDER BY seq DESC", hash(key), hash(session))
	validation.Require(len(changes) > 0, 409, "undoExpired")
	// Validate the entire write set before changing any row. This catches edits
	// from other devices and also a scheduler advancing a reminder cursor.
	for _, c := range changes {
		tbl := c.Str("tbl")
		fields := strings.Fields(undoFields[tbl])
		validation.Require(q.currentTuple(tbl, fields, c.Num("rid")) == c.Str("applied"), 409, "conflict")
		if slices.Contains(fields, "project_id") {
			var body []any
			image := c.Str("applied")
			if image == "" {
				image = c.Str("prior")
			}
			storage.Must(json.Unmarshal([]byte(image), &body))
			validation.Require(q.project(int64(body[1].(float64)))["status"] == "ACTIVE", 409, "archived")
		}
	}
	for _, c := range changes {
		q.reverseRow(c)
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
	q.Run("DELETE FROM reversals WHERE ticket=?", hash(key))
	return storage.Row{"ok": true}
}

func (q query) reverseRow(c storage.Row) {
	tbl, id := c.Str("tbl"), c.Num("rid")
	fields := strings.Fields(undoFields[tbl])
	prior := c.Str("prior")
	if prior == "" {
		switch tbl {
		case "task":
			t := q.One("SELECT * FROM task WHERE id=?", id)
			validation.Require(q.Number("SELECT count(*) FROM rule WHERE archived=0 AND json_extract(spec,'$.taskId')=?", id) == 0, 409, "conflict")
			q.taskAction(t.Num("projectId"), t, "cancel_task", command.Input{TaskID: id, Version: i64(t.Num("version"))})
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
		t := q.One("SELECT project_id,status FROM task WHERE id=?", id)
		q.audit(id, t.Str("status"), t.Str("status"), "undo")
		q.bump(t.Num("projectId"))
	}
	// Rebase only this tab's exact prior image, preserving monotonic versions.
	q.Run(`UPDATE reversals SET applied=? WHERE seq=(SELECT max(seq) FROM reversals WHERE client=? AND tbl=? AND rid=? AND seq<? AND applied=?)`,
		q.currentTuple(tbl, fields, id), c["client"], tbl, id, c["seq"], prior)
}

func i64(v int64) *int64 { return &v }
