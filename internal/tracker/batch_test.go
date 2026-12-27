package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestAtomicBatch(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Roadmap"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B"}}})
	a := command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 1}, {ID: 2, Version: 2}}, Plan: str("2032-02-29"), Due: str("2032-03-01"), Category: str("TEST"), FirstAt: "2099-05-01T10:00", Timezone: "UTC"}
	rejects(t, db, "batch_tasks", a, "conflict")
	count(t, db, "SELECT count(*) FROM rule", 0)
	count(t, db, "SELECT count(*) FROM task WHERE plan_date=''", 2)
	a.Selection[1].Version = 1
	cmd(t, db, "batch_tasks", a)
	count(t, db, "SELECT count(*) FROM task WHERE version=2 AND plan_date='2032-02-29' AND category='TEST' AND due='2032-03-01'", 2)
	count(t, db, "SELECT count(*) FROM task_alert", 2)
	cmd(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: i(2), Assignee: str("Kai")})
	a.Selection = []command.SelectedTask{{ID: 1, Version: 2}, {ID: 2, Version: 3}}
	policy := Policy{SharedDetailsOwner: "Kai"}
	rejects(t, db, "batch_tasks", a, "locked", policy)
	a.Category = nil
	a.Due = str("")
	a.FirstAt = ""
	a.Plan = str("")
	cmd(t, db, "batch_tasks", a, policy)
	count(t, db, "SELECT count(*) FROM task WHERE due='' AND plan_date=''", 2)
	count(t, db, "SELECT count(*) FROM task WHERE status='IN_PROGRESS' AND claim_hash<>''", 1)
}

func TestBatchReschedulesOnlyCurrentInboxAlerts(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Study"})
	cmd(t, db, "quick_add", command.Input{ProjectID: 1, Title: "Measure", FirstAt: "2099-07-01T15:00", Timezone: "UTC"})
	cmd(t, db, "save_followup", command.Input{TaskID: 1, ExpectedVersion: i(1), Title: "Review", Person: "Ash", FirstAt: "2099-07-01T15:00", Timezone: "UTC"})
	a := command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 2}}, ReplaceAlerts: true, FirstAt: "2099-07-02T15:00", Timezone: "UTC"}
	rejects(t, db, "batch_tasks", a, "conflict")
	a.Selection[0].Alerts = []command.AlertVersion{{ID: 1, Version: 1}}
	k := tracked(t, db, "batch_tasks", a)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND id IN (2,3)", 2)
	reverse(t, db, k, "browser", "")
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND id IN (1,2)", 2)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 2)
	a.Selection[0].Version = 4
	rejects(t, db, "batch_tasks", a, "conflict")
	a.Selection[0].Alerts[0].Version = 3
	a.FirstAt = ""
	cmd(t, db, "batch_tasks", a)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 1)
	count(t, db, "SELECT count(*) FROM task_alert WHERE person='Ash' AND closed=0", 1)
}
