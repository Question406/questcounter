package main

type selectedTask struct {
	ID, Version int64
	ClaimToken  string
}

// All cards must still match the selection made by the user. Each field
// obeys the same claim and deadline rules as the single-card editor.
func (q query) batch(pid int64, a args) row {
	require(len(a.Selection) > 0 && len(a.Selection) <= 200, 422, "batchLimit")
	require(a.Plan != nil || a.Due != nil || a.Category != nil || a.FirstAt != "", 422, "invalid_text")
	seen := map[int64]bool{}
	for _, v := range a.Selection {
		require(!seen[v.ID], 422, "duplicate")
		seen[v.ID] = true
		t := q.one("SELECT * FROM task WHERE project_id=? AND id=? AND cancelled=0", pid, v.ID)
		version(&v.Version, t.num("version"))
		require(t["status"] != "DONE", 409, "locked")
		if a.Due != nil || a.Category != nil {
			q.execute("update_task_details", args{TaskID: v.ID, ExpectedVersion: &v.Version, Due: a.Due, Category: a.Category, ClaimToken: v.ClaimToken, sharedDetailsOwner: a.sharedDetailsOwner}, false)
		} else {
			q.exec("UPDATE task SET version=version+1,updated_at=? WHERE id=?", now(), v.ID)
			q.audit(v.ID, t.str("status"), t.str("status"), "batch_tasks")
		}
		if a.Plan != nil {
			q.plan(t, args{PlanDate: *a.Plan})
		}
		if a.FirstAt != "" {
			title := []rune(t.str("title"))
			q.taskAlert(pid, v.ID, "", string(title[:min(len(title), 200)]), a)
		}
	}
	return row{"count": len(a.Selection)}
}
