package tasks

import (
	"crypto/rand"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q Board) audit(id int64, from, to, note string) {
	q.Run("INSERT INTO task_log(task_id,from_status,to_status,note,created_at) VALUES(?,?,?,?,?)", id, from, to, note, storage.Now())
}

func (q Board) move(pid int64, t storage.Row, op string, a command.Input) storage.Row {
	id := a.TaskID
	from, to := t.Str("status"), a.Status
	owner := t.Str("assignee")
	secret := t.Str("claimHash")
	claimed := t["claimedAt"]
	note := a.Note
	if note == "" {
		note = op
	}
	switch op {
	case "claim_task", "claim_next_task":
		validation.Require(from == "TODO", 422, "transition")
		to = "IN_PROGRESS"
	case "block_task":
		to = "BLOCKED"
	case "complete_task":
		to = "DONE"
	case "report_implementation":
		validation.Require(from == "IN_PROGRESS", 422, "transition")
		to = from
	case "reset_task_claim":
		validation.Require(from == "BLOCKED" || from == "IN_PROGRESS", 422, "transition")
		note = validation.Text(a.Note, 4000)
		to = "TODO"
	case "update_task_status":
		validation.Require(to == "TODO" || to == "IN_PROGRESS", 422, "workflow")
	default:
		// Only an explicit board move may use an arbitrary target column.
		validation.Require(op == "move_task", 404, "tool")
	}
	result := storage.Row{"id": id, "taskId": id, "status": to, "version": t.Num("version") + 1}
	if from == to && op == "move_task" {
		q.place(pid, id, to, a)
		q.Run("UPDATE task SET version=version+1,updated_at=? WHERE id=?", storage.Now(), id)
		return result
	}
	validation.Require(from == "TODO" && to == "IN_PROGRESS" ||
		from == "IN_PROGRESS" && (to == "BLOCKED" || to == "TODO" || to == "DONE" || op == "report_implementation") ||
		from == "BLOCKED" && (to == "TODO" || to == "IN_PROGRESS") ||
		from == "DONE" && to == "IN_PROGRESS", 422, "transition")
	if (from == "IN_PROGRESS" || from == "BLOCKED") && op != "reset_task_claim" {
		validation.Require(secret != "" && secret == storage.Fingerprint(a.ClaimToken), 403, "claim")
	}
	if to == "IN_PROGRESS" || to == "DONE" {
		validation.Require(q.Number("SELECT COUNT(*) FROM task_dependency d JOIN task p ON p.id=d.depends_on_task_id WHERE d.task_id=? AND p.status!='DONE'", id) == 0, 422, "dependency")
	}
	if from == "DONE" {
		validation.Require(q.Number("SELECT count(*) FROM task_dependency d JOIN task t ON t.id=d.task_id WHERE d.depends_on_task_id=? AND t.status<>'TODO'", id) == 0, 422, "dependency")
	}
	if to == "IN_PROGRESS" && (from == "TODO" || from == "DONE") {
		// An implicit claim must not silently take a task assigned to someone else.
		if a.Assignee == nil && (owner == "" || owner == q.DefaultAssignee) {
			a.Assignee = &q.DefaultAssignee
		}
		owner = validation.Text(value(a.Assignee), 60)
		token := rand.Text()
		secret = storage.Fingerprint(token)
		result["claimToken"] = token
		claimed = storage.Now()
	}
	if to == "TODO" || to == "DONE" {
		secret = ""
		claimed = nil
		if to == "TODO" {
			owner = t.Str("plannedOwner")
			if owner == "" && q.DefaultAssignee != "" {
				owner = q.DefaultAssignee
				q.Run("UPDATE task SET planned_owner=? WHERE id=?", owner, id)
			}
		}
	}
	var block any
	if from == "BLOCKED" {
		q.Run("UPDATE task_block_event SET cleared_at=? WHERE id=?", storage.Now(), t["currentBlockEventId"])
	}
	if to == "BLOCKED" {
		block = q.recordBlock(pid, id, owner, a)
		note = a.Detail
	}
	if to == "DONE" || op == "report_implementation" {
		q.recordEvidence(id, owner, op, a)
		note = a.Summary
	}
	if from != to {
		q.place(pid, id, to, a)
	}
	q.Run("UPDATE task SET status=?,assignee=?,claim_hash=?,claimed_at=?,current_block_event_id=?,updated_at=?,version=version+1 WHERE id=?", to, owner, secret, claimed, block, storage.Now(), id)
	if to == "DONE" || from == "DONE" {
		if to == "DONE" {
			// Keep the scheduled dates as calendar history. The daily queue excludes completed tasks.
			reminders.StopAlerts(q.Tx, id, 0)
		}
		reminders.SyncDue(q.Tx, id, to == "DONE", a.RestoreRules)
	}
	q.audit(id, from, to, note)
	return result
}

func (q Board) recordBlock(pid, id int64, owner string, a command.Input) int64 {
	validation.Require(strings.TrimSpace(a.Detail) != "", 422, "reason")
	if a.ReasonType == "" {
		a.ReasonType = "OTHER"
	}
	if a.ReasonType == "DEPENDENCY" {
		validation.Require(len(a.BlockingTaskIDs) > 0, 422, "dependency")
	}
	block := q.Run("INSERT INTO task_block_event(task_id,reason_type,detail,blocked_by,blocked_at) VALUES(?,?,?,?,?)", id, a.ReasonType, a.Detail, owner, storage.Now())
	q.Run("UPDATE task_block_event SET review_date=? WHERE id=?", validation.Date(a.ReviewDate), block)
	for _, other := range a.BlockingTaskIDs {
		validation.Require(other != id && q.Number("SELECT count(*) FROM task WHERE id=? AND project_id=? AND cancelled=0", other, pid) == 1, 422, "dependency")
		q.Run("INSERT INTO task_block_dependency(block_event_id,blocking_task_id) VALUES(?,?)", block, other)
	}
	return block
}

func (q Board) recordEvidence(id int64, owner, op string, a command.Input) {
	validation.Require(strings.TrimSpace(a.Summary) != "" && len(a.VerificationResults) > 0, 422, "evidence")
	stage := "completion"
	if op == "report_implementation" {
		stage = "implementation"
	}
	eid := q.Run("INSERT INTO task_completion_evidence(task_id,summary,changed_files,commit_ref,completed_by,completed_at,stage) VALUES(?,?,?,?,?,?,?)", id, a.Summary, a.ChangedFiles, a.CommitRef, owner, storage.Now(), stage)
	for _, v := range a.VerificationResults {
		validation.Require(strings.TrimSpace(v.Name) != "" && (v.Result == "PASSED" || v.Result == "FAILED" && stage == "implementation" || v.Result == "NOT_RUN" && strings.TrimSpace(v.Detail) != ""), 422, "evidence")
		q.Run("INSERT INTO task_completion_verification(evidence_id,name,result,detail) VALUES(?,?,?,?)", eid, v.Name, v.Result, v.Detail)
	}
}
