package tasks_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestAtomicBatch(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Roadmap"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B"}}})
	a := command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 1}, {ID: 2, Version: 2}}, Plan: new("2032-02-29"), Due: new("2032-03-01"), Category: new("TEST"), FirstAt: "2099-05-01T10:00", Timezone: "UTC"}
	testkit.Rejects(t, db, "batch_tasks", a, "conflict")
	testkit.Count(t, db, "SELECT count(*) FROM rule", 0)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date=''", 2)
	a.Selection[1].Version = 1
	testkit.Call(t, db, "batch_tasks", a)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE version=2 AND plan_date='2032-02-29' AND category='TEST' AND due='2032-03-01'", 2)
	testkit.Count(t, db, "SELECT count(*) FROM task_alert", 2)
	testkit.Call(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: new(int64(2)), Assignee: new("Kai")})
	a.Selection = []command.SelectedTask{{ID: 1, Version: 2}, {ID: 2, Version: 3}}
	policy := tracker.Policy{SharedDetailsOwner: "Kai"}
	testkit.Rejects(t, db, "batch_tasks", a, "locked", policy)
	a.Category = nil
	a.Due = new("")
	a.FirstAt = ""
	a.Plan = new("")
	testkit.Call(t, db, "batch_tasks", a, policy)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE due='' AND plan_date=''", 2)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE status='IN_PROGRESS' AND claim_hash<>''", 1)
}

func TestBatchReschedulesOnlyCurrentInboxAlerts(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Study"})
	testkit.Call(t, db, "quick_add", command.Input{ProjectID: 1, Title: "Measure", FirstAt: "2099-07-01T15:00", Timezone: "UTC"})
	testkit.Call(t, db, "save_followup", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Title: "Review", Person: "Ash", FirstAt: "2099-07-01T15:00", Timezone: "UTC"})
	a := command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 2}}, ReplaceAlerts: true, FirstAt: "2099-07-02T15:00", Timezone: "UTC"}
	testkit.Rejects(t, db, "batch_tasks", a, "conflict")
	a.Selection[0].Alerts = []command.AlertVersion{{ID: 1, Version: 1}}
	k := testkit.Tracked(t, db, "batch_tasks", a)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND id IN (2,3)", 2)
	testkit.Reverse(t, db, k, "browser", "")
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND id IN (1,2)", 2)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 2)
	a.Selection[0].Version = 4
	testkit.Rejects(t, db, "batch_tasks", a, "conflict")
	a.Selection[0].Alerts[0].Version = 3
	a.FirstAt = ""
	testkit.Call(t, db, "batch_tasks", a)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 1)
	testkit.Count(t, db, "SELECT count(*) FROM task_alert WHERE person='Ash' AND closed=0", 1)
}
