package tracker

import (
	"crypto/rand"
	"time"
)

func installTaskFields(q query) {
	q.exec(`ALTER TABLE task ADD COLUMN planned_owner TEXT NOT NULL DEFAULT '';
 UPDATE task SET planned_owner=coalesce(assignee,'') WHERE status='TODO';
 ALTER TABLE task ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE task_block_event ADD COLUMN review_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE rule ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;`)
}

func (q query) taskAction(pid int64, t row, op string, a args) row {
	version(a.Version, t.num("version"))
	id := a.TaskID
	if op == "handoff_task" {
		require(t["status"] == "IN_PROGRESS" || t["status"] == "BLOCKED", 422, "transition")
		owner := text(ptr(a.Assignee), 60)
		reason := text(a.Note, 4000)
		token := rand.Text()
		q.exec("UPDATE task SET claim_hash=?,assignee=?,claimed_at=?,updated_at=?,version=version+1 WHERE id=?", hash(token), owner, now(), now(), id)
		q.audit(id, t.str("status"), t.str("status"), t.str("assignee")+" → "+owner+" · "+reason)
		return row{"taskId": id, "status": t["status"], "claimToken": token}
	}
	require(t["status"] == "TODO", 422, "transition")
	if op == "prioritize_task" {
		first := q.number("SELECT min(sort_order) FROM task WHERE project_id=?", pid)
		q.exec("UPDATE task SET sort_order=?,version=version+1,updated_at=? WHERE id=?", first-1, now(), id)
	} else {
		cancel := op == "cancel_task"
		require(cancel == (t.num("cancelled") == 0), 422, "transition")
		if cancel {
			require(q.number("SELECT count(*) FROM task_dependency WHERE depends_on_task_id=?", id) == 0, 422, "dependency")
			require(q.number("SELECT count(*) FROM task_block_dependency d JOIN task_block_event b ON b.id=d.block_event_id WHERE d.blocking_task_id=? AND b.cleared_at IS NULL", id) == 0, 422, "dependency")
		}
		q.exec("UPDATE task SET cancelled=?,version=version+1,updated_at=? WHERE id=?", cancel, now(), id)
		if cancel {
			q.clearPlan(id)
			q.stopAlerts(id, 0)
		}
		q.syncDue(id, cancel, a.RestoreRules)
	}
	q.audit(id, "TODO", "TODO", op)
	q.bump(pid)
	return row{"id": id}
}

// Link to a civil deadline in the chosen zone. The server is authoritative
// even if the form has been open while another client changed the deadline.
func (s *ruleSpec) relative(due string) {
	d, err := time.Parse(time.DateOnly, due)
	require(err == nil && s.BeforeDays >= 0 && s.BeforeDays <= 3650, 422, "missingDue")
	s.FirstAt = d.AddDate(0, 0, -s.BeforeDays).Format(time.DateOnly) + "T" + s.LocalTime
	s.Frequency = "once"
	s.Align = true
}
func (q query) syncDue(id int64, stop, resume bool) {
	t := q.one("SELECT due FROM task WHERE id=?", id)
	for _, r := range q.rows("SELECT * FROM rule WHERE json_extract(spec,'$.taskId')=? AND archived=0", id) {
		s := decodeRule(r.str("spec"))
		missing := t.str("due") == ""
		enabled, suspended := r.num("enabled") == 1, r.num("suspended") == 1
		var next any
		if stop || missing {
			suspended = enabled || suspended
			enabled = false
		} else {
			s.relative(t.str("due"))
			next = s.occurrence(time.Now().Unix(), true)
			enabled = enabled || resume && suspended
			suspended = false
		}
		q.reconcile(r.num("id"), s, true)
		q.exec("UPDATE rule SET spec=?,enabled=?,suspended=?,next_at=?,version=version+1 WHERE id=?", encode(s), enabled, suspended, next, r["id"])
	}
}
