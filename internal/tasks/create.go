package tasks

import (
	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func category(s string) string {
	if s == "" {
		return "OTHER"
	}
	return validation.Text(s, 30)
}

func (q Board) createTasks(pid int64, tasks []command.Task) []int64 {
	validation.Require(len(tasks) > 0, 422, "empty_tasks")
	maxOrder := q.Number("SELECT coalesce(max(sort_order),0) FROM task WHERE project_id=?", pid)
	pos := q.Number("SELECT coalesce(max(position),0) FROM task WHERE project_id=? AND status='TODO'", pid)
	ids := make([]int64, len(tasks))
	for i, t := range tasks {
		owner := q.DefaultAssignee
		if t.Assignee != nil {
			owner = *t.Assignee
		}
		ids[i] = q.Run("INSERT INTO task(project_id,title,description,status,category,sort_order,position,assignee,planned_owner,due,created_at,updated_at) VALUES(?,?,?,'TODO',?,?,?,?,?,?,?,?)", pid, validation.Text(t.Title, 300), t.Description, category(t.Category), maxOrder+int64(i)+1, pos+int64(i)+1, owner, owner, validation.Date(t.Due), storage.Now(), storage.Now())
		q.audit(ids[i], "", "TODO", "create_tasks")
	}
	for i, t := range tasks {
		deps := t.DependsOnTaskIds
		for _, idx := range t.DependsOnIndexes {
			validation.Require(idx >= 1 && idx <= len(ids), 422, "dependency")
			deps = append(deps, ids[idx-1])
		}
		q.dependencies(pid, ids[i], deps)
	}
	q.bump(pid)
	return ids
}

// Use one transaction and one receipt for capture, scheduling and delivery.
func (q Board) quickAdd(pid int64, a command.Input) storage.Row {
	title := validation.Text(a.Title, 200)
	id := q.createTasks(pid, []command.Task{{Title: title, Due: value(a.Due)}})[0]
	if a.PlanDate != "" || a.PlanEnd != nil {
		q.plan(storage.Row{"id": id}, command.Input{PlanDate: a.PlanDate, PlanEnd: a.PlanEnd})
	}
	out := storage.Row{"id": id, "version": int64(1)}
	if a.FirstAt != "" {
		out["ruleId"] = reminders.TaskAlert(q.Tx, pid, id, "", title, a)
	}
	return out
}
