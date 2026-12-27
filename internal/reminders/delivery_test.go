package reminders_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestAlignedClockAndEditedSchedule(t *testing.T) {
	s := schedule.Spec{Title: "Weekly", Frequency: "weekly", Timezone: "Asia/Shanghai", FirstAt: "2027-01-06T15:00", Weekdays: []int{1}, LocalTime: "09:00", Align: true, Board: true}
	runs := s.Preview(testkit.Unix("2027-01-01T01:00:00Z"))
	for j, w := range []string{"2027-01-11T01:00:00Z", "2027-01-18T01:00:00Z", "2027-01-25T01:00:00Z"} {
		testkit.Want(t, runs[j], testkit.Unix(w))
	}
	s.Timezone = "America/New_York"
	s.FirstAt = "2026-03-08T02:30"
	s.LocalTime = "02:30"
	s.Weekdays = []int{0}
	testkit.Want(t, s.First().Format(schedule.Wall), "2026-03-15T02:30")
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "A"})
	s.Align = false
	s.FirstAt = "2020-01-01T09:00"
	s.Timezone = "UTC"
	a := command.Input{ProjectID: 1, Enabled: true, Rule: &s}
	testkit.Call(t, db, "save_rule", a)
	a.RuleID = 1
	a.Version = new(int64(1))
	s.LocalTime = "10:00"
	testkit.Call(t, db, "save_rule", a)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at>unixepoch()", 1)
}

func TestRemovedTargetAndPauseDuringDispatch(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "A"})
	var requests atomic.Int32
	started, release := make(chan struct{}), make(chan struct{})
	receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if requests.Add(1) == 1 {
			close(started)
			<-release
		}
		w.WriteHeader(503)
	}))
	defer receiver.Close()
	s := schedule.Spec{Title: "Send", Frequency: "once", Timezone: "UTC", FirstAt: "2020-01-01T09:00", Webhooks: []string{receiver.URL + "/first", receiver.URL + "/second"}}
	a := command.Input{ProjectID: 1, Enabled: true, Rule: &s}
	testkit.Call(t, db, "save_rule", a)
	engine := reminders.NewWorker(db, true, func() {})
	at := time.Now().Unix()
	end := make(chan error, 1)
	go func() { end <- engine.Tick(context.Background(), at) }()
	<-started
	a.RuleID = 1
	a.Version = new(int64(1))
	a.Enabled = false
	testkit.Call(t, db, "save_rule", a)
	board := s
	board.Webhooks = nil
	board.Board = true
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &board})
	testkit.Must(t, engine.Prepare(t.Context(), at+1))
	close(release)
	testkit.Must(t, <-end)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE target='board' AND status='sent'", 1)
	testkit.Want(t, requests.Load(), int32(1))
	a.Rule = &board
	a.Enabled = true
	a.Version = new(int64(2))
	testkit.Call(t, db, "save_rule", a)
	testkit.Must(t, engine.Tick(context.Background(), at+6))
	testkit.Want(t, requests.Load(), int32(1))
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='cancelled'", 2)
}

// A deliberately different first run may be in the past. Creation from the
// editor must use the same future occurrence shown by preview_rule.
func TestPreviewMatchesNewScheduleWithFirstException(t *testing.T) {
	db := testkit.Fresh(t)
	testkit.Call(t, db, "create_project", command.Input{Name: "Test"})
	s := schedule.Spec{Title: "Monday", Frequency: "weekly", FirstAt: "2020-01-01T14:00", LocalTime: "09:00", Timezone: "UTC", Weekdays: []int{1}, Board: true}
	runs := s.Preview(time.Now().Unix())
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &s, FutureOnly: true})
	var at int64
	testkit.Must(t, db.QueryRow("SELECT next_at FROM rule").Scan(&at))
	testkit.Want(t, at, runs[0])
}
