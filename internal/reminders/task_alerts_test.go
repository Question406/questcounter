package reminders_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestQuickCaptureAtomic(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Daily"})
	a := command.Input{ProjectID: 1, Title: "Review", PlanDate: "2099-01-08", FirstAt: "2099-01-08T15:00", Timezone: "Invalid/Here", RequestID: "capture"}
	policy := tracker.Policy{DefaultAssignee: "Alex"}
	testkit.Rejects(t, db, "quick_add", a, "timezone", policy)
	testkit.Count(t, db, "SELECT count(*) FROM task", 0)
	a.Timezone = "Asia/Shanghai"
	testkit.Call(t, db, "quick_add", a, policy)
	testkit.Call(t, db, "quick_add", a, policy)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE assignee='Alex' AND plan_date='2099-01-08' AND due=''", 1)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-01-08 07:00')", 1)
	testkit.Call(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1))})
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 0)
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		r := reminders.List(q, 1)["rules"].([]storage.Row)[0]
		testkit.Want(t, r.Num("captureId"), int64(1))
		testkit.Want(t, r.Num("captureClosed"), int64(1))
		return nil
	})
	testkit.Must(t, err)
}

func TestFollowupInboxLifecycle(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Follow"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Proposal", Assignee: new("Alex")}}})
	a := command.Input{TaskID: 1, Person: "Jin", Title: "Feedback", FirstAt: "2099-06-01T12:00", Timezone: "UTC", ExpectedVersion: new(int64(1))}
	rule := testkit.Call(t, db, "save_followup", a).Num("ruleId")
	testkit.Rejects(t, db, "rule_state", command.Input{RuleID: rule, ProjectID: 1, Version: new(int64(1))}, "locked")
	a.RuleID = rule
	a.ExpectedVersion = new(int64(2))
	a.FirstAt = "2099-06-02T12:00"
	a.RuleID = testkit.Call(t, db, "save_followup", a).Num("ruleId")
	s := reminders.NewWorker(db, false, func() {})
	testkit.Must(t, s.Prepare(t.Context(), testkit.Unix("2099-06-01T12:01:00Z")))
	testkit.Count(t, db, "SELECT count(*) FROM delivery", 0)
	for range 2 {
		testkit.Must(t, s.Prepare(t.Context(), testkit.Unix("2099-06-02T12:01:00Z")))
	}
	testkit.Count(t, db, "SELECT count(*) FROM delivery", 1)
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		testkit.Want(t, len(reminders.Followups(q, 1)), 1)
		history := reminders.List(q, 1)
		testkit.Want(t, len(history["rules"].([]storage.Row)), 0)
		testkit.Want(t, history["deliveries"].([]storage.Row)[0].Num("taskId"), int64(1))
		testkit.Want(t, reminders.Inbox(q, false)[0].Num("taskId"), int64(1))
		return nil
	})
	testkit.Must(t, err)
	a.ExpectedVersion = new(int64(3))
	testkit.Call(t, db, "resolve_followup", a)
	testkit.Count(t, db, "SELECT count(*) FROM task_alert WHERE closed=0", 0)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE status='TODO' AND assignee='Alex'", 1)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE seen=0", 0)
}
