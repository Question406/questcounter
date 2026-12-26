package main

import "testing"

func TestAtomicBatch(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", args{Name: "Roadmap"})
	cmd(t, db, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "A"}, {Title: "B"}}})
	a := args{ProjectID: 1, Selection: []selectedTask{{ID: 1, Version: 1}, {ID: 2, Version: 2}}, Plan: str("2032-02-29"), Due: str("2032-03-01"), Category: str("TEST"), FirstAt: "2099-05-01T10:00", Timezone: "UTC"}
	rejects(t, db, "batch_tasks", a, "conflict")
	count(t, db, "SELECT count(*) FROM rule", 0)
	count(t, db, "SELECT count(*) FROM task WHERE plan_date=''", 2)
	a.Selection[1].Version = 1
	cmd(t, db, "batch_tasks", a)
	count(t, db, "SELECT count(*) FROM task WHERE version=2 AND plan_date='2032-02-29' AND category='TEST' AND due='2032-03-01'", 2)
	count(t, db, "SELECT count(*) FROM task_alert", 2)
	cmd(t, db, "claim_task", args{TaskID: 2, ExpectedVersion: i(2), Assignee: str("Kai")})
	a.Selection = []selectedTask{{ID: 1, Version: 2}, {ID: 2, Version: 3}}
	a.sharedDetailsOwner = "Kai"
	rejects(t, db, "batch_tasks", a, "locked")
	a.Category = nil
	a.Due = str("")
	a.FirstAt = ""
	a.Plan = str("")
	cmd(t, db, "batch_tasks", a)
	count(t, db, "SELECT count(*) FROM task WHERE due='' AND plan_date=''", 2)
	count(t, db, "SELECT count(*) FROM task WHERE status='IN_PROGRESS' AND claim_hash<>''", 1)
}
