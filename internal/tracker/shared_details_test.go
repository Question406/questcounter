package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestSharedDetailsAreLimited(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Access"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Check"}}})
	cmd(t, db, "claim_task", command.Input{TaskID: 1, ExpectedVersion: i(1), Assignee: str("Jo")})
	policy := Policy{SharedDetailsOwner: "Jo"}
	for _, change := range []command.Input{{Title: "Retitle"}, {Assignee: str("Sam")}, {Category: str("DOC")}, {PrerequisiteTaskIDs: []int64{}}} {
		change.TaskID = 1
		change.ExpectedVersion = i(2)

		rejects(t, db, "update_task_details", change, "locked", policy)
	}
	a := command.Input{TaskID: 1, ExpectedVersion: i(2), Status: "TODO", ClaimToken: "stale"}
	rejects(t, db, "set_task_dependencies", a, "locked", policy)
	for _, op := range []string{"block_task", "report_implementation", "complete_task", "update_task_status"} {
		rejects(t, db, op, a, "claim", policy)
	}
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND version=2 AND assignee='Jo' AND status='IN_PROGRESS'", 1)
}
