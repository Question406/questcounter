package reminders_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestDurableDelivery(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "live.sqlite")
	db := testkit.Open(t, path)
	var mu sync.Mutex
	seen := map[string][]string{}
	receiver := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct{ EventID string }
		if json.NewDecoder(r.Body).Decode(&payload) != nil || payload.EventID == "" || r.Header.Get("Idempotency-Key") != payload.EventID {
			t.Error("event identity")
		}
		mu.Lock()
		defer mu.Unlock()
		endpoint := r.URL.Path
		seen[endpoint] = append(seen[endpoint], payload.EventID)
		if endpoint == "/retry" && len(seen[endpoint]) == 1 {
			w.WriteHeader(503)
			return
		}
		w.WriteHeader(204)
	}))
	defer receiver.Close()
	testkit.Call(t, db, "create_project", command.Input{Name: "First"})
	testkit.Call(t, db, "create_project", command.Input{Name: "Second"})
	s := schedule.Spec{Title: "review", FirstAt: "2026-01-01T09:00", LocalTime: "10:00", Timezone: "UTC", Frequency: "days", Interval: 2, Board: true, Webhooks: []string{receiver.URL + "/ok", receiver.URL + "/retry"}}
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &s})
	s.Frequency = "weekly"
	s.Weekdays = []int{1}
	s.Timezone = "Asia/Tokyo"
	s.Webhooks = nil
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 2, Enabled: true, Rule: &s})
	s.Frequency = "once"
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 2, Enabled: false, Rule: &s})
	tick := testkit.Unix("2026-01-10T10:01:00Z")
	// Simulate a process crash after enqueue but before sending.
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any { return reminders.Enqueue(q, tick) })
	testkit.Must(t, err)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE attempts=0", 4)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE due=unixepoch('2026-01-09 10:00:00')", 3)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE due=unixepoch('2026-01-05 01:00:00')", 1)
	testkit.Must(t, db.Close())
	db = testkit.Open(t, path)
	engine := reminders.NewWorker(db, true, func() {})
	testkit.Must(t, engine.Tick(context.Background(), tick))
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND attempts=1", 3)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE last_result='HTTP 503'", 1)
	// Online backup while a single failed target has a pending retry.
	backup := filepath.Join(dir, "snapshot.sqlite")
	restored := filepath.Join(dir, "restored.sqlite")
	testkit.Must(t, tracker.Database.Backup(path, backup))
	if tracker.Database.Backup(path, backup) == nil {
		t.Fatal("overwrote backup")
	}
	testkit.Must(t, db.Close())
	testkit.Must(t, tracker.Database.Backup(backup, restored))
	db = testkit.Open(t, restored)
	engine = reminders.NewWorker(db, true, func() {})
	testkit.Must(t, engine.Tick(context.Background(), tick+3))
	testkit.Must(t, engine.Tick(context.Background(), tick+6))
	testkit.Must(t, engine.Tick(context.Background(), tick+60))
	testkit.Must(t, storage.Check(db))
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND attempts=2", 1)
	testkit.Count(t, db, "SELECT count(DISTINCT event_id) FROM delivery", 2)
	mu.Lock()
	defer mu.Unlock()
	testkit.Want(t, len(seen["/ok"]), 1)
	testkit.Want(t, len(seen["/retry"]), 2)
	testkit.Want(t, seen["/ok"][0], seen["/retry"][1])
	testkit.Want(t, seen["/retry"][0], seen["/retry"][1])
}

func TestColdStartCoalescesUnsentEvents(t *testing.T) {
	path := filepath.Join(t.TempDir(), "cold.sqlite")
	db := testkit.Open(t, path)
	testkit.Call(t, db, "create_project", command.Input{Name: "personal"})
	spec := schedule.Spec{FirstAt: "2026-01-01T09:00", Frequency: "days", LocalTime: "09:00", Timezone: "UTC", Interval: 1, Board: true, Title: "Daily"}
	testkit.Call(t, db, "save_rule", command.Input{ProjectID: 1, Enabled: true, Rule: &spec})
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any { return reminders.Enqueue(q, spec.First().Unix()) })
	testkit.Must(t, err)
	testkit.Must(t, db.Close())
	db = testkit.Open(t, path)
	engine := reminders.NewWorker(db, false, func() {})
	testkit.Must(t, engine.Tick(context.Background(), testkit.Unix("2027-01-20T08:00:00Z")))
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='skipped'", 1)
	testkit.Count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND due=unixepoch('2027-01-19 09:00:00')", 1)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2027-01-20 09:00:00')", 1)
}
