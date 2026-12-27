package tracker

import (
	"crypto/rand"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q query) taskAction(pid int64, t storage.Row, op string, a command.Input) storage.Row {
	validation.Version(a.Version, t.Num("version"))
	id := a.TaskID
	if op == "handoff_task" {
		validation.Require(t["status"] == "IN_PROGRESS" || t["status"] == "BLOCKED", 422, "transition")
		owner := validation.Text(ptr(a.Assignee), 60)
		reason := validation.Text(a.Note, 4000)
		token := rand.Text()
		q.Run("UPDATE task SET claim_hash=?,assignee=?,claimed_at=?,updated_at=?,version=version+1 WHERE id=?", hash(token), owner, storage.Now(), storage.Now(), id)
		q.audit(id, t.Str("status"), t.Str("status"), t.Str("assignee")+" → "+owner+" · "+reason)
		return storage.Row{"taskId": id, "status": t["status"], "claimToken": token}
	}
	validation.Require(t["status"] == "TODO", 422, "transition")
	if op == "prioritize_task" {
		first := q.Number("SELECT min(sort_order) FROM task WHERE project_id=?", pid)
		q.Run("UPDATE task SET sort_order=?,version=version+1,updated_at=? WHERE id=?", first-1, storage.Now(), id)
	} else {
		cancel := op == "cancel_task"
		validation.Require(cancel == (t.Num("cancelled") == 0), 422, "transition")
		if cancel {
			validation.Require(q.Number("SELECT count(*) FROM task_dependency WHERE depends_on_task_id=?", id) == 0, 422, "dependency")
			validation.Require(q.Number("SELECT count(*) FROM task_block_dependency d JOIN task_block_event b ON b.id=d.block_event_id WHERE d.blocking_task_id=? AND b.cleared_at IS NULL", id) == 0, 422, "dependency")
		}
		q.Run("UPDATE task SET cancelled=?,version=version+1,updated_at=? WHERE id=?", cancel, storage.Now(), id)
		if cancel {
			q.clearPlan(id)
			q.stopAlerts(id, 0)
		}
		q.syncDue(id, cancel, a.RestoreRules)
	}
	q.audit(id, "TODO", "TODO", op)
	q.bump(pid)
	return storage.Row{"id": id}
}

func (q query) syncDue(id int64, stop, resume bool) {
	t := q.One("SELECT due FROM task WHERE id=?", id)
	for _, r := range q.Rows("SELECT * FROM rule WHERE json_extract(spec,'$.taskId')=? AND archived=0", id) {
		s := decodeRule(r.Str("spec"))
		missing := t.Str("due") == ""
		enabled, suspended := r.Num("enabled") == 1, r.Num("suspended") == 1
		var next any
		if stop || missing {
			suspended = enabled || suspended
			enabled = false
		} else {
			s.Relative(t.Str("due"))
			next = s.Occurrence(time.Now().Unix(), true)
			enabled = enabled || resume && suspended
			suspended = false
		}
		q.reconcile(r.Num("id"), s, true)
		q.Run("UPDATE rule SET spec=?,enabled=?,suspended=?,next_at=?,version=version+1 WHERE id=?", storage.JSON(s), enabled, suspended, next, r["id"])
	}
}
