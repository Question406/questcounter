package tracker

import (
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
)

func TestCalendarZoneAndRecurrence(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Forecast"})
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "Publication", Due: "2025-03-09"}}})
	cmd(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &schedule.Spec{Board: true, Title: "Check", FirstAt: "2025-03-07T21:00", Frequency: "days", LocalTime: "21:00", Interval: 1, Timezone: "America/New_York"}})
	_, err := transaction(db, func(q query) any {
		reminders.Enqueue(q.Tx, time.Date(2025, 3, 8, 3, 0, 0, 0, time.UTC).Unix())
		q.Run("UPDATE delivery SET status='sent'")
		r := q.calendar("2025-03-08", "2025-03-11", time.UTC)
		want(t, len(r), 4)
		want(t, r[1].Str("day"), "2025-03-09")
		want(t, r[1].Str("kind"), "due")
		want(t, r[3].Num("at")-r[2].Num("at"), int64(23*3600))
		want(t, storage.JSON(r), storage.JSON(q.calendar("2025-03-08", "2025-03-11", time.UTC)))
		return nil
	})
	must(t, err)
	_, err = transaction(db, func(q query) any { return q.calendar("2025-01-01", "2025-03-01", time.UTC) })
	if err == nil {
		t.Fatal("unbounded calendar query")
	}
}
