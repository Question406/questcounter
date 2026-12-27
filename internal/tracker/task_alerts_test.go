package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestQuickCaptureAtomic(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Daily"})
	a := command.Input{ProjectID: 1, Title: "Review", PlanDate: "2099-01-08", FirstAt: "2099-01-08T15:00", Timezone: "Invalid/Here", RequestID: "capture"}
	policy := Policy{DefaultAssignee: "Alex"}
	rejects(t, db, "quick_add", a, "timezone", policy)
	count(t, db, "SELECT count(*) FROM task", 0)
	a.Timezone = "Asia/Shanghai"
	cmd(t, db, "quick_add", a, policy)
	cmd(t, db, "quick_add", a, policy)
	count(t, db, "SELECT count(*) FROM task WHERE assignee='Alex' AND plan_date='2099-01-08' AND due=''", 1)
	count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2099-01-08 07:00')", 1)
	cmd(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: i(1)})
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 0)
	_, err := transaction(db, func(q query) any {
		r := q.reminders(1)["rules"].([]storage.Row)[0]
		want(t, r.Num("captureId"), int64(1))
		want(t, r.Num("captureClosed"), int64(1))
		return nil
	})
	must(t, err)
}

func TestFollowupInboxLifecycle(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Follow"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Proposal", Assignee: str("Alex")}}})
	a := command.Input{TaskID: 1, Person: "Jin", Title: "Feedback", FirstAt: "2099-06-01T12:00", Timezone: "UTC", ExpectedVersion: i(1)}
	rule := cmd(t, db, "save_followup", a).Num("ruleId")
	rejects(t, db, "rule_state", command.Input{RuleID: rule, ProjectID: 1, Version: i(1)}, "locked")
	a.RuleID = rule
	a.ExpectedVersion = i(2)
	a.FirstAt = "2099-06-02T12:00"
	a.RuleID = cmd(t, db, "save_followup", a).Num("ruleId")
	s := scheduler{db: db, notify: func() {}}
	must(t, s.prepare(ts("2099-06-01T12:01:00Z")))
	count(t, db, "SELECT count(*) FROM delivery", 0)
	for range 2 {
		must(t, s.prepare(ts("2099-06-02T12:01:00Z")))
	}
	count(t, db, "SELECT count(*) FROM delivery", 1)
	_, err := transaction(db, func(q query) any {
		want(t, len(q.followups(1)), 1)
		history := q.reminders(1)
		want(t, len(history["rules"].([]storage.Row)), 0)
		want(t, history["deliveries"].([]storage.Row)[0].Num("taskId"), int64(1))
		want(t, q.inbox(false)[0].Num("taskId"), int64(1))
		return nil
	})
	must(t, err)
	a.ExpectedVersion = i(3)
	cmd(t, db, "resolve_followup", a)
	count(t, db, "SELECT count(*) FROM task_alert WHERE closed=0", 0)
	count(t, db, "SELECT count(*) FROM task WHERE status='TODO' AND assignee='Alex'", 1)
	count(t, db, "SELECT count(*) FROM delivery WHERE seen=0", 0)
}
