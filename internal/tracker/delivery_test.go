package tracker

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
)

func TestAlignedClockAndEditedSchedule(t *testing.T) {
	s := schedule.Spec{Title: "Weekly", Frequency: "weekly", Timezone: "Asia/Shanghai", FirstAt: "2027-01-06T15:00", Weekdays: []int{1}, LocalTime: "09:00", Align: true, Board: true}
	runs := s.Preview(ts("2027-01-01T01:00:00Z"))
	for j, w := range []string{"2027-01-11T01:00:00Z", "2027-01-18T01:00:00Z", "2027-01-25T01:00:00Z"} {
		want(t, runs[j], ts(w))
	}
	s.Timezone = "America/New_York"
	s.FirstAt = "2026-03-08T02:30"
	s.LocalTime = "02:30"
	s.Weekdays = []int{0}
	want(t, s.First().Format(schedule.Wall), "2026-03-15T02:30")
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "A"})
	s.Align = false
	s.FirstAt = "2020-01-01T09:00"
	s.Timezone = "UTC"
	a := command.Input{ProjectID: 1, Enabled: true, Rule: &s}
	cmd(t, db, "save_rule", a)
	a.RuleID = 1
	a.Version = i(1)
	s.LocalTime = "10:00"
	cmd(t, db, "save_rule", a)
	count(t, db, "SELECT count(*) FROM rule WHERE next_at>unixepoch()", 1)
}

func TestRemovedTargetAndPauseDuringDispatch(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "A"})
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
	cmd(t, db, "save_rule", a)
	engine := scheduler{db, true, func() {}}
	at := time.Now().Unix()
	end := make(chan error, 1)
	go func() { end <- engine.tick(context.Background(), at) }()
	<-started
	a.RuleID = 1
	a.Version = i(1)
	a.Enabled = false
	cmd(t, db, "save_rule", a)
	board := s
	board.Webhooks = nil
	board.Board = true
	cmd(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &board})
	must(t, engine.prepare(at+1))
	close(release)
	must(t, <-end)
	count(t, db, "SELECT count(*) FROM delivery WHERE target='board' AND status='sent'", 1)
	want(t, requests.Load(), int32(1))
	a.Rule = &board
	a.Enabled = true
	a.Version = i(2)
	cmd(t, db, "save_rule", a)
	must(t, engine.tick(context.Background(), at+6))
	want(t, requests.Load(), int32(1))
	count(t, db, "SELECT count(*) FROM delivery WHERE status='cancelled'", 2)
}

// A deliberately different first run may be in the past. Creation from the
// editor must use the same future occurrence shown by preview_rule.
func TestPreviewMatchesNewScheduleWithFirstException(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "Test"})
	s := schedule.Spec{Title: "Monday", Frequency: "weekly", FirstAt: "2020-01-01T14:00", LocalTime: "09:00", Timezone: "UTC", Weekdays: []int{1}, Board: true}
	runs := s.Preview(time.Now().Unix())
	cmd(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &s, FutureOnly: true})
	var at int64
	must(t, db.QueryRow("SELECT next_at FROM rule").Scan(&at))
	want(t, at, runs[0])
}
