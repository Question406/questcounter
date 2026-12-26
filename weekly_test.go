package main

import (
	"testing"
	"time"
)

func TestWeeklyWindowsAndSavedDrafts(t *testing.T) {
	db := fresh(t)
	for _, name := range []string{"A", "B"} {
		cmd(t, db, "create_project", args{Name: name})
	}
	cmd(t, db, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "One", Due: "2027-03-22"}, {Title: "Two", Due: "2027-03-23"}}})
	token := cmd(t, db, "claim_task", args{TaskID: 1, ExpectedVersion: i(1), Assignee: str("A")}).str("claimToken")
	cmd(t, db, "block_task", args{TaskID: 1, ClaimToken: token, Detail: "Awaiting hardware"})
	token = cmd(t, db, "claim_task", args{TaskID: 2, ExpectedVersion: i(1), Assignee: str("A")}).str("claimToken")
	cmd(t, db, "complete_task", args{TaskID: 2, ClaimToken: token, Summary: "Verified", VerificationResults: []verification{{Name: "Check", Result: "PASSED"}}})
	for _, day := range []string{"2027-03-08", "2027-03-09", "2027-03-15", "2027-03-16"} {
		cmd(t, db, "save_experiment", args{ProjectID: 1, Title: "Run", Experiment: &experimentInput{Day: day, Hypothesis: "Observe", Results: "5", Conclusion: "Unclear"}})
	}
	a := args{Content: "Reviewed draft", ProgressDate: "2027-03-15", ExpectedVersion: i(0)}
	cmd(t, db, "save_weekly", a)
	rejects(t, db, "save_weekly", a, "conflict")
	a.ExpectedVersion = i(1)
	cmd(t, db, "save_weekly", a)
	_, err := transaction(db, func(q query) any {
		// At the local start boundary, in the week crossing the DST change.
		q.exec("UPDATE task_completion_evidence SET completed_at='2027-03-09T08:00:00Z'")
		at := time.Date(2027, 3, 15, 11, 0, 0, 0, viewerZone("America/Los_Angeles"))
		v := q.weekly(0, at)
		want(t, v["draft"].(row).num("version"), int64(2))
		groups := v["groups"].(map[string][]row)
		for k, n := range map[string]int{"completed": 1, "experiments": 2, "blockers": 1, "upcoming": 1, "highlights": 0} {
			want(t, len(groups[k]), n)
		}
		want(t, len(q.weekly(2, at)["drafts"].([]row)), 0)
		want(t, len(q.weekly(2, at)["groups"].(map[string][]row)["completed"]), 0)
		return nil
	})
	must(t, err)
	count(t, db, "SELECT count(*) FROM project_knowledge", 0)
}
