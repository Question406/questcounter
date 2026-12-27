package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestPersonalDayAndChecklist(t *testing.T) {
	db := fresh(t)
	for _, name := range []string{"Alpha", "Beta"} {
		p := cmd(t, db, "create_project", command.Input{Name: name})
		cmd(t, db, "create_tasks", command.Input{ProjectID: p.Num("id"), Tasks: []command.Task{{Title: "Review", Due: "2099-10-10"}}})
	}
	day := "2099-01-03"
	one := command.Input{TaskID: 1, PlanDate: day, ExpectedVersion: i(1)}
	cmd(t, db, "plan_task", one)
	rejects(t, db, "plan_task", one, "conflict")
	cmd(t, db, "plan_task", command.Input{TaskID: 2, PlanDate: day, ExpectedVersion: i(1), BeforeID: i(1)})
	count(t, db, "SELECT count(*) FROM task WHERE id=2 AND day_order=1 AND sort_order=1 AND due='2099-10-10'", 1)
	yes := true
	cmd(t, db, "plan_task", command.Input{TaskID: 1, PlanDate: day, Pinned: &yes, ExpectedVersion: i(2)})
	rejects(t, db, "plan_task", command.Input{TaskID: 2, PlanDate: day, ExpectedVersion: i(2), BeforeID: i(1)}, "conflict")
	cmd(t, db, "plan_task", command.Input{TaskID: 1, PlanDate: "2099-01-04", ExpectedVersion: i(3)})
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND day_pinned=0 AND due='2099-10-10'", 1)
	item := cmd(t, db, "save_check_item", command.Input{TaskID: 1, Title: "Read", ExpectedVersion: i(4)}).Num("itemId")
	rejects(t, db, "delete_check_item", command.Input{TaskID: 2, ItemID: item, ExpectedVersion: i(2)}, "not_found")
	cmd(t, db, "save_check_item", command.Input{TaskID: 1, ItemID: item, Checked: &yes, ExpectedVersion: i(5)})
	count(t, db, "SELECT count(*) FROM check_item WHERE checked=1", 1)
	cmd(t, db, "delete_check_item", command.Input{TaskID: 1, ItemID: item, ExpectedVersion: i(6)})
	count(t, db, "SELECT count(*) FROM check_item", 0)
	cmd(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: i(7)})
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND plan_date=''", 1)
}
