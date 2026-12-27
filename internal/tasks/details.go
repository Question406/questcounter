package tasks

import (
	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// A personal board can let its clients maintain a named owner's task details.
// The name scopes the records, not the client. It never grants a claim.
func sharesTaskDetails(t storage.Row, owner string) bool {
	return owner != "" && t.Str("assignee") == owner && t.Num("cancelled") == 0 &&
		(t["status"] == "IN_PROGRESS" || t["status"] == "BLOCKED")
}

func (q Board) editDetails(pid int64, t storage.Row, op string, a command.Input) storage.Row {
	oldDue := t.Str("due")
	claimed := a.ClaimToken != "" && t.Str("claimHash") == storage.Fingerprint(a.ClaimToken)
	// The holder of a blocked task keeps the full editor.
	limited := t["status"] == "BLOCKED" && q.SharedDetailsOwner != "" && !claimed
	if t["status"] == "IN_PROGRESS" || limited {
		validation.Require(op == "update_task_details" && a.Title == "" && a.Assignee == nil && a.Category == nil && a.PrerequisiteTaskIDs == nil, 409, "locked")
		validation.Require(claimed || sharesTaskDetails(t, q.SharedDetailsOwner), 403, "claim")
	} else {
		validation.Require(t["status"] == "TODO" || t["status"] == "BLOCKED", 409, "locked")
	}
	if op == "set_task_dependencies" {
		validation.Require(a.PrerequisiteTaskIDs != nil, 422, "dependency")
	}
	if a.PrerequisiteTaskIDs != nil {
		q.dependencies(pid, a.TaskID, a.PrerequisiteTaskIDs)
	}
	if a.Title != "" {
		t["title"] = validation.Text(a.Title, 300)
	}
	if a.Description != nil {
		t["description"] = *a.Description
	}
	if a.Category != nil {
		t["category"] = category(*a.Category)
	}
	if a.Due != nil {
		t["due"] = validation.Date(*a.Due)
	}
	if a.Assignee != nil {
		validation.Require(t["status"] == "TODO" || t.Str("assignee") == *a.Assignee, 409, "locked")
		t["assignee"] = *a.Assignee
		if t["status"] == "TODO" {
			q.Run("UPDATE task SET planned_owner=? WHERE id=?", *a.Assignee, a.TaskID)
		}
	}
	q.Run("UPDATE task SET title=?,description=?,category=?,due=?,assignee=?,version=version+1,updated_at=? WHERE id=?", t["title"], t["description"], t["category"], t["due"], t["assignee"], storage.Now(), a.TaskID)
	if oldDue != t.Str("due") {
		reminders.SyncDue(q.Tx, a.TaskID, false, a.RestoreRules)
	}
	q.audit(a.TaskID, t.Str("status"), t.Str("status"), op)
	return q.detail(pid, a.TaskID)
}

func (q Board) detail(pid, id int64) storage.Row {
	t := q.One("SELECT * FROM task WHERE project_id=? AND id=?", pid, id)
	delete(t, "claimHash")
	t["checklist"] = q.Rows("SELECT id,title,checked FROM check_item WHERE task_id=? ORDER BY id", id)
	t["prerequisites"] = q.Rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE task_id=?", id)
	t["downstreamTasks"] = q.Rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.task_id WHERE d.depends_on_task_id=?", id)
	t["currentBlocker"] = nil
	t["completionEvidence"] = nil
	t["history"] = q.Rows("SELECT * FROM task_log WHERE task_id=? ORDER BY id", id)
	blocks := q.Rows("SELECT * FROM task_block_event WHERE task_id=? ORDER BY id", id)
	for _, b := range blocks {
		if b["id"] == t["currentBlockEventId"] {
			b["blockingTasks"] = q.Rows("SELECT t.id,t.title,t.status FROM task_block_dependency d JOIN task t ON t.id=d.blocking_task_id WHERE block_event_id=?", b["id"])
			t["currentBlocker"] = b
		}
		b["blocking"] = q.Rows("SELECT * FROM task_block_dependency WHERE block_event_id=?", b["id"])
	}
	t["blocks"] = blocks
	evidence := q.Rows("SELECT * FROM task_completion_evidence WHERE task_id=? ORDER BY id", id)
	for _, e := range evidence {
		e["verificationResults"] = q.Rows("SELECT * FROM task_completion_verification WHERE evidence_id=? ORDER BY id", e["id"])
		e["verifications"] = e["verificationResults"]
		if e["stage"] == "completion" {
			t["completionEvidence"] = e
		}
	}
	t["evidence"] = evidence
	t["acceptance"] = q.Rows("SELECT * FROM acceptance_event WHERE task_id=? ORDER BY id", id)
	return t
}

// Detail assembles task evidence, follow-ups and the shared editing flag.
func (q Board) Detail(project storage.Row, id int64) storage.Row {
	t := q.detail(project.Num("id"), id)
	t["followups"] = reminders.Followups(q.Tx, id)
	t["sharedDetails"] = project["status"] == "ACTIVE" && sharesTaskDetails(t, q.SharedDetailsOwner)
	return t
}
