package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestDefaultAssigneeReceipts(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Requests"})
	batch := command.Input{ProjectID: 1, RequestID: "new", Tasks: []command.Task{{Title: "Task"}}}
	policy := tracker.Policy{DefaultAssignee: "Alex"}
	testkit.Call(t, db, "create_tasks", batch, policy)
	policy.DefaultAssignee = "Sam"
	testkit.Call(t, db, "create_tasks", batch, policy)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE assignee='Alex'", 1)
	batch.Tasks[0].Assignee = new("")
	testkit.Rejects(t, db, "create_tasks", batch, "request_id", policy)
	batch.RequestID = "blank"
	testkit.Call(t, db, "create_tasks", batch, policy)
	batch.Tasks[0].Assignee = nil
	testkit.Rejects(t, db, "create_tasks", batch, "request_id", policy)

	// A request with no configured default leaves the task unassigned.
	policy.DefaultAssignee = ""
	batch.RequestID = "legacy"
	testkit.Call(t, db, "create_tasks", batch, policy)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE assignee=''", 2)
	// Receipt for this request with the original empty-string assignee encoding.
	const fingerprint = "47186a0fc501350c5cc6c45fb90278431ac53ff0cd5bac293a8fe35bad7a1e9f"
	_, err := db.Exec("UPDATE creation SET fingerprint=? WHERE request_id='legacy'", fingerprint)
	testkit.Must(t, err)
	policy.DefaultAssignee = "Sam"
	testkit.Call(t, db, "create_tasks", batch, policy)
	testkit.Count(t, db, "SELECT count(*) FROM task", 3)
}
