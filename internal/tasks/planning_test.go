package tasks_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestPersonalDayAndChecklist(t *testing.T) {
	db := testkit.Fresh(t)
	for _, name := range []string{"Alpha", "Beta"} {
		p := testkit.Call(t, db, "create_project", command.Input{Name: name})
		testkit.Call(t, db, "create_tasks", command.Input{ProjectID: p.Num("id"), Tasks: []command.Task{{Title: "Review", Due: "2099-10-10"}}})
	}
	day := "2099-01-03"
	one := command.Input{TaskID: 1, PlanDate: day, ExpectedVersion: new(int64(1))}
	testkit.Call(t, db, "plan_task", one)
	testkit.Rejects(t, db, "plan_task", one, "conflict")
	testkit.Call(t, db, "plan_task", command.Input{TaskID: 2, PlanDate: day, ExpectedVersion: new(int64(1)), BeforeID: new(int64(1))})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=2 AND day_order=1 AND sort_order=1 AND due='2099-10-10'", 1)
	yes := true
	testkit.Call(t, db, "plan_task", command.Input{TaskID: 1, PlanDate: day, Pinned: &yes, ExpectedVersion: new(int64(2))})
	testkit.Rejects(t, db, "plan_task", command.Input{TaskID: 2, PlanDate: day, ExpectedVersion: new(int64(2)), BeforeID: new(int64(1))}, "conflict")
	testkit.Call(t, db, "plan_task", command.Input{TaskID: 1, PlanDate: "2099-01-04", ExpectedVersion: new(int64(3))})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND day_pinned=0 AND due='2099-10-10'", 1)
	item := testkit.Call(t, db, "save_check_item", command.Input{TaskID: 1, Title: "Read", ExpectedVersion: new(int64(4))}).Num("itemId")
	testkit.Rejects(t, db, "delete_check_item", command.Input{TaskID: 2, ItemID: item, ExpectedVersion: new(int64(2))}, "not_found")
	testkit.Call(t, db, "save_check_item", command.Input{TaskID: 1, ItemID: item, Checked: &yes, ExpectedVersion: new(int64(5))})
	testkit.Count(t, db, "SELECT count(*) FROM check_item WHERE checked=1", 1)
	testkit.Call(t, db, "delete_check_item", command.Input{TaskID: 1, ItemID: item, ExpectedVersion: new(int64(6))})
	testkit.Count(t, db, "SELECT count(*) FROM check_item", 0)
	testkit.Call(t, db, "cancel_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(7))})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND plan_date=''", 1)
}
