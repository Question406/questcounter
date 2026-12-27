package tracker

import (
	"crypto/sha256"
	"fmt"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func ptr(s *string) string {
	if s != nil {
		return *s
	}
	return ""
}

func hash(token string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(token))) }

func (q query) execute(op string, a command.Input) storage.Row {
	validation.Require(command.Lookup(op) != "", 404, "tool")
	switch op {
	case "sync_draft":
		return q.syncDraft(a)
	case "save_view", "delete_view":
		return q.saveView(op, a)
	case "save_weekly":
		return reports.SaveWeekly(q.Tx, a)
	case "project_state":
		return q.projectState(a)
	case "save_channel":
		return reminders.SaveChannel(q.Tx, a, q.policy.LocalHooks)
	case "read_all", "snooze", "read_delivery":
		return reminders.UpdateInbox(q.Tx, op, a)
	case "create_project", "update_project":
		return q.saveProject(op, a)
	}

	p := q.activeProject(a)
	pid := p.Num("id")
	if a.Version == nil {
		a.Version = a.ExpectedVersion
	}
	switch op {
	case "batch_tasks":
		return q.batch(pid, a)
	case "save_experiment", "archive_experiment":
		return research.SaveExperiment(q.Tx, pid, op, a)
	case "save_resource", "delete_resource":
		return research.SaveResource(q.Tx, pid, op, a)
	case "quick_add":
		return q.quickAdd(pid, a)
	case "create_tasks":
		return storage.Row{"ids": q.createTasks(pid, a.Tasks)}
	case "submit_knowledge_draft", "update_draft":
		return q.saveKnowledge(pid, op, a)
	case "review_knowledge":
		return q.reviewKnowledge(pid, a)
	case "save_rule":
		return reminders.SaveRule(q.Tx, pid, a, q.policy.LocalHooks)
	case "save_defaults":
		return reminders.SaveDefaults(q.Tx, p, a, q.policy.LocalHooks)
	case "rule_state":
		return reminders.SetRuleState(q.Tx, pid, a)
	case "delivery_action":
		return reminders.DeliveryAction(q.Tx, pid, a)
	}
	return q.taskCommand(p, op, a)
}
