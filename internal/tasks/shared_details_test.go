package tasks_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestSharedDetailsAreLimited(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Access"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Check"}}})
	testkit.Call(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Assignee: new("Jo")})
	policy := tracker.Policy{SharedDetailsOwner: "Jo"}
	for _, change := range []command.Input{{Title: "Retitle"}, {Assignee: new("Sam")}, {Category: new("DOC")}, {PrerequisiteTaskIDs: []int64{}}} {
		change.TaskID = 1
		change.ExpectedVersion = new(int64(2))

		testkit.Rejects(t, db, "update_task_details", change, "locked", policy)
	}
	a := command.Input{TaskID: 1, ExpectedVersion: new(int64(2)), Status: "TODO", ClaimToken: "stale"}
	testkit.Rejects(t, db, "set_task_dependencies", a, "locked", policy)
	for _, op := range []string{"block_task", "report_implementation", "complete_task", "update_task_status"} {
		testkit.Rejects(t, db, op, a, "claim", policy)
	}
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND version=2 AND assignee='Jo' AND status='IN_PROGRESS'", 1)
}
