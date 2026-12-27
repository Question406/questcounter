package tasks_test

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tasks"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestCalendarZoneAndRecurrence(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Forecast"})
	testkit.Call(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Publication", Due: "2025-03-09"}}})
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &schedule.Spec{Board: true, Title: "Check", FirstAt: "2025-03-07T21:00", Frequency: "days", LocalTime: "21:00", Interval: 1, Timezone: "America/New_York"}})
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		reminders.Enqueue(q, time.Date(2025, 3, 8, 3, 0, 0, 0, time.UTC).Unix())
		q.Run("UPDATE delivery SET status='sent'")
		r := (tasks.Board{Tx: q}).Calendar("2025-03-08", "2025-03-11", time.UTC)
		testkit.Want(t, len(r), 4)
		testkit.Want(t, r[1].Str("day"), "2025-03-09")
		testkit.Want(t, r[1].Str("kind"), "due")
		testkit.Want(t, r[3].Num("at")-r[2].Num("at"), int64(23*3600))
		testkit.Want(t, storage.JSON(r), storage.JSON((tasks.Board{Tx: q}).Calendar("2025-03-08", "2025-03-11", time.UTC)))
		return nil
	})
	testkit.Must(t, err)
	_, err = storage.Transact(t.Context(), db, func(q storage.Tx) any { return (tasks.Board{Tx: q}).Calendar("2025-01-01", "2025-03-01", time.UTC) })
	if err == nil {
		t.Fatal("unbounded calendar query")
	}
}
