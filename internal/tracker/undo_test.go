package tracker

import (
	"database/sql"
	"errors"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func tracked(t *testing.T, db *sql.DB, op string, a command.Input) string {
	t.Helper()
	r, err := transaction(db, func(q query) any { q.policy.LocalHooks = true; return q.withUndo(op, a, "browser") })
	must(t, err)
	k := r.(storage.Row).Str("undoKey")
	if k == "" {
		t.Fatal("no reversal for", op)
	}
	return k
}

func reverse(t *testing.T, db *sql.DB, k, client, code string) {
	t.Helper()
	_, err := transaction(db, func(q query) any { return q.undo(client, k) })
	if code == "" {
		must(t, err)
		return
	}
	var f validation.Error
	if !errors.As(err, &f) || f.Code != code {
		t.Fatalf("expected %s, got %v", code, err)
	}
}

func TestUndoChainAndConcurrentBatch(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Release"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "A"}, {Title: "B"}}})
	k := tracked(t, db, "batch_tasks", command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 1}, {ID: 2, Version: 1}}, Due: str("2099-01-05"), Plan: str("2099-01-04"), FirstAt: "2099-01-05T10:30", Timezone: "UTC"})
	next := tracked(t, db, "save_check_item", command.Input{TaskID: 1, Title: "Inspect", ExpectedVersion: i(2)})
	reverse(t, db, next, "other", "undoExpired")
	reverse(t, db, next, "browser", "")
	reverse(t, db, next, "browser", "undoExpired")
	count(t, db, "SELECT count(*) FROM check_item", 0)
	reverse(t, db, k, "browser", "")
	count(t, db, "SELECT count(*) FROM task WHERE plan_date='' AND due='' AND version>=3", 2)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1", 0)
	k = tracked(t, db, "batch_tasks", command.Input{ProjectID: 1, Selection: []command.SelectedTask{{ID: 1, Version: 5}, {ID: 2, Version: 3}}, Plan: str("2099-06-01")})
	cmd(t, db, "update_task_details", command.Input{TaskID: 1, ExpectedVersion: i(6), Title: "Elsewhere"})
	reverse(t, db, k, "browser", "conflict")
	count(t, db, "SELECT count(*) FROM task WHERE plan_date='2099-06-01'", 2)
}

func TestUndoLinksAndCapturedTasks(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Issue"})
	add := tracked(t, db, "quick_add", command.Input{Title: "Draft", ProjectID: 1, PlanDate: "2099-11-15", RequestID: "create"})
	reverse(t, db, add, "browser", "")
	count(t, db, "SELECT cancelled FROM task", 1)
	cmd(t, db, "save_resource", command.Input{ProjectID: 1, Name: "Paper", Kind: "paper", URL: "https://example.org"})
	remove := tracked(t, db, "delete_resource", command.Input{ProjectID: 1, ResourceID: 1, ExpectedVersion: i(1)})
	reverse(t, db, remove, "browser", "")
	count(t, db, "SELECT version FROM resource", 2)
}
