package tracker

import (
	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func (q boardTx) execute(op string, a command.Input) storage.Row {
	validation.Require(command.Lookup(op) != "", 404, "tool")
	switch op {
	case "move_plans":
		return q.movePlans(a.Plans)
	case "sync_draft":
		return q.syncDraft(a)
	case "save_view", "delete_view":
		return q.tasks().SaveView(op, a)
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
	case "save_experiment", "archive_experiment":
		return research.SaveExperiment(q.Tx, pid, op, a)
	case "save_resource", "delete_resource":
		return research.SaveResource(q.Tx, pid, op, a)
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
	return q.tasks().Apply(p, op, a)
}

// The entire review shares one transaction and one undo ticket. Reuse the
// regular plan checks for every project, including stale and cancelled tasks.
func (q boardTx) movePlans(plans []command.PlanMove) storage.Row {
	validation.Require(len(plans) > 0 && len(plans) <= 200, 422, "batchLimit")
	seen := map[int64]bool{}
	for _, move := range plans {
		validation.Require(!seen[move.TaskID], 422, "duplicate")
		seen[move.TaskID] = true
		validation.Require(move.PlanDate != "", 422, "date")
		a := command.Input{TaskID: move.TaskID, Version: &move.ExpectedVersion, PlanDate: move.PlanDate}
		q.tasks().Apply(q.activeProject(a), "plan_task", a)
	}
	return storage.Row{"count": len(plans)}
}
