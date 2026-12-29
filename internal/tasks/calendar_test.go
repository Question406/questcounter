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

func TestRangePlans(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Lab"})
	a := command.Input{ProjectID: 1, Title: "Collect", PlanDate: "2032-02-28", PlanEnd: new("2032-03-01"), Due: new("2032-03-09")}
	testkit.Call(t, db, "quick_add", a)
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		board := tasks.Board{Tx: q}
		events := board.Calendar("2032-03-01", "2032-03-03", time.UTC)
		testkit.Want(t, len(events), 1)
		testkit.Want(t, events[0].Str("day"), "2032-03-01")
		testkit.Want(t, events[0].Str("planDate"), "2032-02-28")
		testkit.Want(t, events[0].Str("planEnd"), "2032-03-01")
		testkit.Want(t, len(board.Calendar("2032-03-02", "2032-03-03", time.UTC)), 0)
		testkit.Want(t, len(board.Calendar("2032-02-27", "2032-02-28", time.UTC)), 0)
		return nil
	})
	testkit.Must(t, err)
	move := command.Input{TaskID: 1, ExpectedVersion: new(int64(1)), PlanDate: "2032-12-31"}
	testkit.Call(t, db, "plan_task", move)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_end='2033-01-02' AND due='2032-03-09'", 1)
	testkit.Rejects(t, db, "plan_task", move, "conflict")
	move.ExpectedVersion = new(int64(2))
	move.PlanEnd = new("2032-12-30")
	testkit.Rejects(t, db, "plan_task", move, "date")
	move.PlanEnd = new("2033-01-10")
	ticket := testkit.Tracked(t, db, "plan_task", move)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_end='2033-01-10'", 1)
	testkit.Reverse(t, db, ticket, "browser", "")
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_end='2033-01-02'", 1)
	testkit.Call(t, db, "plan_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(4))})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='' AND plan_end='' AND due='2032-03-09'", 1)
	a.PlanDate = ""
	testkit.Rejects(t, db, "quick_add", a, "date")
	testkit.Count(t, db, "SELECT count(*) FROM task", 1)
}
