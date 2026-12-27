package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestUndoChainAndConcurrentBatch(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Release"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B"}}})
	k := testkit.Tracked(t, db, "batch_tasks", command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 1}, {ID: 2, Version: 1}}, Due: new("2099-01-05"), Plan: new("2099-01-04"), FirstAt: "2099-01-05T10:30", Timezone: "UTC"})
	next := testkit.Tracked(t, db, "save_check_item", command.Input{TaskID: 1, Title: "Inspect", ExpectedVersion: new(int64(2))})
	testkit.Reverse(t, db, next, "other", "undoExpired")
	testkit.Reverse(t, db, next, "browser", "")
	testkit.Reverse(t, db, next, "browser", "undoExpired")
	testkit.Count(t, db, "SELECT count(*) FROM check_item", 0)
	testkit.Reverse(t, db, k, "browser", "")
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='' AND due='' AND version>=3", 2)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 0)
	k = testkit.Tracked(t, db, "batch_tasks", command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 5}, {ID: 2, Version: 3}}, Plan: new("2099-06-01")})
	testkit.Call(t, db, "update_task_details", command.Input{TaskID: 1, ExpectedVersion: new(int64(6)), Title: "Elsewhere"})
	testkit.Reverse(t, db, k, "browser", "conflict")
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='2099-06-01'", 2)
}

func TestUndoLinksAndCapturedTasks(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Issue"})
	add := testkit.Tracked(t, db, "quick_add", command.Input{Title: "Draft", ProjectID: 1, PlanDate: "2099-11-15", RequestID: "create"})
	testkit.Reverse(t, db, add, "browser", "")
	testkit.Count(t, db, "SELECT cancelled FROM task", 1)
	testkit.Call(t, db, "save_resource", command.Input{ProjectID: 1, Name: "Paper", Kind: "paper", URL: "https://example.org"})
	remove := testkit.Tracked(t, db, "delete_resource", command.Input{ProjectID: 1, ResourceID: 1, ExpectedVersion: new(int64(1))})
	testkit.Reverse(t, db, remove, "browser", "")
	testkit.Count(t, db, "SELECT version FROM resource", 2)
}
