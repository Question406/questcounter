package tracker

import (
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

type alertVersion struct{ ID, Version int64 }

type selectedTask struct {
	Alerts      []alertVersion
	ID, Version int64
	ClaimToken  string
}

// All cards must still match the selection made by the user. Each field
// obeys the same claim and deadline rules as the single-card editor.
func (q query) batch(pid int64, a args) storage.Row {
	validation.Require(len(a.Selection) > 0 && len(a.Selection) <= 200, 422, "batchLimit")
	validation.Require(a.Plan != nil || a.Due != nil || a.Category != nil || a.FirstAt != "" || a.ReplaceAlerts, 422, "invalid_text")
	seen := map[int64]bool{}
	for _, v := range a.Selection {
		validation.Require(!seen[v.ID], 422, "duplicate")
		seen[v.ID] = true
		t := q.One("SELECT * FROM task WHERE project_id=? AND id=? AND cancelled=0", pid, v.ID)
		validation.Version(&v.Version, t.Num("version"))
		validation.Require(t["status"] != "DONE", 409, "locked")
		if a.Due != nil || a.Category != nil {
			q.execute("update_task_details", args{TaskID: v.ID, ExpectedVersion: &v.Version, Due: a.Due, Category: a.Category, ClaimToken: v.ClaimToken, sharedDetailsOwner: a.sharedDetailsOwner}, false)
		} else {
			q.Run("UPDATE task SET version=version+1,updated_at=? WHERE id=?", storage.Now(), v.ID)
			q.audit(v.ID, t.Str("status"), t.Str("status"), "batch_tasks")
		}
		if a.Plan != nil {
			q.plan(t, args{PlanDate: *a.Plan})
		}
		if a.ReplaceAlerts {
			// Only fixed, pending inbox alerts are bulk-editable. Preserve relative
			// deadlines, follow-ups, recurring rules and any external destinations.
			current := q.Rows(`SELECT r.id,r.version FROM rule r JOIN task_alert a ON a.rule_id=r.id
 WHERE a.task_id=? AND a.person='' AND a.closed=0 AND r.archived=0 AND r.enabled=1 AND r.next_at>unixepoch()
 AND json_extract(r.spec,'$.frequency')='once' AND json_extract(r.spec,'$.board')=1
 AND coalesce(json_array_length(r.spec,'$.webhooks'),0)=0 AND coalesce(json_array_length(r.spec,'$.channelIds'),0)=0 ORDER BY r.id`, v.ID)
			validation.Require(len(current) == len(v.Alerts), 409, "conflict")
			for idx, r := range current {
				validation.Require(v.Alerts[idx].ID == r.Num("id") && v.Alerts[idx].Version == r.Num("version"), 409, "conflict")
				q.stopAlerts(v.ID, r.Num("id"))
			}
		}
		if a.FirstAt != "" {
			title := []rune(t.Str("title"))
			q.taskAlert(pid, v.ID, "", string(title[:min(len(title), 200)]), a)
		}
	}
	return storage.Row{"count": len(a.Selection)}
}
