package tracker

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
)

func TestHealthSignals(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Waiting"})
	cmd(t, db, "create_project", command.Input{Name: "On track"})
	cmd(t, db, "create_project", command.Input{Name: "Archive"})
	cmd(t, db, "project_state", command.Input{ProjectID: 3, Version: i(1), Status: "ARCHIVED"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Paper", Due: "2099-01-16"}}})
	cmd(t, db, "save_followup", command.Input{TaskID: 1, ExpectedVersion: i(1), Person: "L", Title: "Answer", FirstAt: "2099-01-15T08:00", Timezone: "UTC"})
	cmd(t, db, "save_experiment", command.Input{ProjectID: 2, Title: "Run", Experiment: &command.Experiment{Day: "2099-01-14", Hypothesis: "Why", Results: "Pass", NextStep: "Retest"}})
	_, err := transaction(db, func(q query) any {
		q.Run("UPDATE project SET created_at='2099-01-01',updated_at='2099-01-15'")
		q.Run("UPDATE task_log SET created_at='2099-01-15'")
		at := time.Date(2099, 1, 15, 9, 0, 0, 0, time.UTC)
		found := q.projectHealth(at)
		want(t, len(found), 2)
		want(t, found[0]["stale"], any(true))
		want(t, found[0]["missing"], any(true))
		want(t, len(found[0]["waiting"].([]storage.Row)), 1)
		want(t, len(found[0]["deadlines"].([]storage.Row)), 1)
		want(t, found[1]["stale"], any(false))
		want(t, found[1]["missing"], any(false))
		want(t, q.projectHealth(at.Add(-2 * time.Hour))[0]["missing"], any(false))
		return nil
	})
	must(t, err)
}
