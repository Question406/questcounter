package reports_test

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestHealthSignals(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Waiting"})
	testkit.Call(t, db, "create_project", command.Input{Name: "On track"})
	testkit.Call(t, db, "create_project", command.Input{Name: "Archive"})
	testkit.Call(t, db, "project_state", command.Input{ProjectID: 3, Version: new(int64(1)), Status: "ARCHIVED"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Paper", Due: "2099-01-16"}}})
	testkit.Call(t, db, "save_followup", command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), Person: "L", Title: "Answer", FirstAt: "2099-01-15T08:00", Timezone: "UTC"})
	testkit.Call(t, db, "save_experiment", command.Input{ProjectID: 2, Title: "Run", Experiment: &command.Experiment{Day: "2099-01-14", Hypothesis: "Why", Results: "Pass", NextStep: "Retest"}})
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		q.Run("UPDATE project SET created_at='2099-01-01',updated_at='2099-01-15'")
		q.Run("UPDATE task_log SET created_at='2099-01-15'")
		at := time.Date(2099, 1, 15, 9, 0, 0, 0, time.UTC)
		found := reports.Health(q, at)
		testkit.Want(t, len(found), 2)
		testkit.Want(t, found[0]["stale"], any(true))
		testkit.Want(t, found[0]["missing"], any(true))
		testkit.Want(t, len(found[0]["waiting"].([]storage.Row)), 1)
		testkit.Want(t, len(found[0]["deadlines"].([]storage.Row)), 1)
		testkit.Want(t, found[1]["stale"], any(false))
		testkit.Want(t, found[1]["missing"], any(false))
		testkit.Want(t, reports.Health(q, at.Add(-2*time.Hour))[0]["missing"], any(false))
		return nil
	})
	testkit.Must(t, err)
}
