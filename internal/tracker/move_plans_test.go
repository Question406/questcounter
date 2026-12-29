package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestMovePlansAcrossProjects(t *testing.T) {
	db := testkit.Fresh(t)
	for i, name := range []string{"Lab", "Audit"} {
		testkit.Call(t, db, "create_project", command.Input{Name: name})
		testkit.Call(t, db, "quick_add", command.Input{ProjectID: int64(i + 1), Title: name, PlanDate: "2032-02-28", PlanEnd: new("2032-03-01"), Due: new("2032-02-27")})
	}
	testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, Assignee: new("Kai"), ExpectedVersion: new(int64(1))})
	first := command.PlanMove{TaskID: 1, ExpectedVersion: 2, PlanDate: "2032-12-31"}
	second := command.PlanMove{TaskID: 2, ExpectedVersion: 1, PlanDate: "2033-01-01"}
	for code, bad := range map[string]command.PlanMove{
		"conflict":  {TaskID: 2, ExpectedVersion: 2, PlanDate: "2033-01-01"},
		"duplicate": first, "date": {TaskID: 2, ExpectedVersion: 1, PlanDate: "2033-02-29"},
	} {
		testkit.Rejects(t, db, "move_plans", command.Input{Plans: []command.PlanMove{first, bad}}, code)
		testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='2032-02-28' AND plan_end='2032-03-01'", 2)
	}
	testkit.Rejects(t, db, "move_plans", command.Input{}, "batchLimit")
	testkit.Rejects(t, db, "move_plans", command.Input{Plans: make([]command.PlanMove, 201)}, "batchLimit")
	k := testkit.Tracked(t, db, "move_plans", command.Input{Plans: []command.PlanMove{first, second}})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND status='IN_PROGRESS' AND length(claim_hash)>0 AND plan_end='2033-01-02' AND due='2032-02-27'", 1)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=2 AND version=2 AND plan_end='2033-01-03' AND due='2032-02-27'", 1)
	testkit.Reverse(t, db, k, "browser", "")
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='2032-02-28' AND plan_end='2032-03-01'", 2)
}
