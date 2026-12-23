package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
func want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}
func database(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, e := openDB(path, true)
	must(t, e)
	t.Cleanup(func() { db.Close() })
	return db
}
func fresh(t *testing.T) *sql.DB { return database(t, filepath.Join(t.TempDir(), "test.sqlite")) }
func cmd(t *testing.T, db *sql.DB, op string, a args) row {
	t.Helper()
	v, e := transaction(db, func(q query) any { return q.command(op, a, true) })
	must(t, e)
	return v.(row)
}
func rejects(t *testing.T, db *sql.DB, op string, a args, code string) {
	t.Helper()
	_, e := transaction(db, func(q query) any { return q.command(op, a, true) })
	var f fault
	if !errors.As(e, &f) || f.message != code {
		t.Fatalf("%s: got %v, want %s", op, e, code)
	}
}
func count(t *testing.T, db *sql.DB, s string, expected int) {
	t.Helper()
	var n int
	must(t, db.QueryRow(s).Scan(&n))
	want(t, n, expected)
}
func i(v int64) *int64     { return &v }
func str(v string) *string { return &v }
func TestWorkflow(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", args{Name: " A "})
	rejects(t, db, "create_project", args{Name: "a"}, "duplicate")
	rejects(t, db, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "a", DependsOnIndexes: []int{2}}, {Title: "b", DependsOnIndexes: []int{1}}}}, "cycle")
	count(t, db, "SELECT count(*) FROM task", 0)
	cmd(t, db, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "a"}, {Title: "b", DependsOnIndexes: []int{1}}, {Title: "c"}}})
	move := args{ProjectID: 1, TaskID: 3, Version: i(1), BoardVersion: i(2), BeforeID: i(1), Status: "TODO"}
	cmd(t, db, "move_task", move)
	count(t, db, "SELECT count(*) FROM task WHERE id=3 AND sort_order=3 AND position=0", 1)
	rejects(t, db, "move_task", move, "conflict")
	move.TaskID = 1
	rejects(t, db, "move_task", move, "conflict")
	move.BoardVersion = i(3)
	move.BeforeID = nil
	move.Status = "DONE"
	rejects(t, db, "move_task", move, "transition")
	move.TaskID = 2
	move.Status = "IN_PROGRESS"
	move.Assignee = str("tester")
	rejects(t, db, "move_task", move, "dependency")
	claim := cmd(t, db, "claim_next_task", args{ProjectName: "a", Category: str("OTHER"), Assignee: str("A")})
	want(t, claim.num("id"), int64(1))
	rejects(t, db, "update_task_details", args{TaskID: 1, Title: "change", ExpectedVersion: i(2)}, "locked")
	a := args{TaskID: 1, ClaimToken: "wrong"}
	rejects(t, db, "complete_task", a, "claim")
	a.ClaimToken = claim.str("claimToken")
	rejects(t, db, "complete_task", a, "evidence")
	rejects(t, db, "block_task", a, "reason")
	a.Detail = "waiting for review"
	a.BlockingTaskIDs = []int64{3}
	cmd(t, db, "block_task", a)
	a.Status = "IN_PROGRESS"
	cmd(t, db, "update_task_status", a)
	a.Summary = "results"
	a.VerificationResults = []verification{{Name: "test", Result: "FAILED"}}
	cmd(t, db, "report_implementation", a)
	rejects(t, db, "complete_task", a, "evidence")
	count(t, db, "SELECT count(*) FROM task_completion_evidence", 1)
	a.VerificationResults[0].Result = "PASSED"
	cmd(t, db, "complete_task", a)
	count(t, db, "SELECT count(*) FROM task_block_event WHERE cleared_at IS NOT NULL", 1)
	count(t, db, "SELECT count(*) FROM task_completion_evidence WHERE stage='completion'", 1)
	cmd(t, db, "claim_task", args{TaskID: 2, ExpectedVersion: i(1), Assignee: str("S")})
	rejects(t, db, "update_task_status", args{TaskID: 1, Status: "IN_PROGRESS", Assignee: str("S")}, "dependency")
	cmd(t, db, "submit_knowledge_draft", args{ProjectID: 1, Title: "项目进展 · 2027-02-01", Kind: "CONVENTION", Content: "draft", SourceTaskID: i(1)})
	review := args{ProjectName: "A", KnowledgeID: 1, Status: "ACTIVE", ExpectedRevision: 1}
	cmd(t, db, "review_knowledge", review)
	rejects(t, db, "review_knowledge", review, "conflict")
	cmd(t, db, "submit_knowledge_draft", args{ProjectID: 1, Title: "项目进展 · 2027-02-02", Kind: "CONVENTION", Content: "unpublished"})
	out, err := transaction(db, func(q query) any { return q.projects()[0]["latest"] })
	must(t, err)
	want(t, out.(row).str("content"), "draft")
}
func TestSimultaneousWriters(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", args{Name: "same"})
	errs := make(chan error, 2)
	for _, name := range []string{"left", "right"} {
		go func() {
			_, e := transaction(db, func(q query) any {
				return q.command("update_project", args{ProjectID: 1, Version: i(1), Name: name}, false)
			})
			errs <- e
		}()
	}
	ok := 0
	for range 2 {
		if e := <-errs; e == nil {
			ok++
		} else {
			want(t, e.Error(), "conflict")
		}
	}
	want(t, ok, 1)
}
func TestAccess(t *testing.T) {
	db := fresh(t)
	s := &server{db: db, token: "test"}
	h := s.handler()
	for _, tc := range []struct {
		token, origin, header string
		code                  int
	}{{"", "", "1", 401}, {"test", "https://other", "1", 403}, {"test", "", "", 403}, {"test", "https://tracker.test", "1", 200}} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "https://tracker.test/api/call/create_project", strings.NewReader(`{"name":"personal"}`))
		r.Header.Set("X-Tracker", tc.header)
		r.Header.Set("Authorization", "Bearer "+tc.token)
		r.Header.Set("Origin", tc.origin)
		h.ServeHTTP(w, r)
		want(t, w.Code, tc.code)
	}
	count(t, db, "SELECT count(*) FROM project", 1)
}
func ts(s string) int64 {
	v, e := time.Parse(time.RFC3339, s)
	if e != nil {
		panic(e)
	}
	return v.Unix()
}
func TestWallClock(t *testing.T) {
	s := ruleSpec{Frequency: "days", Interval: 1, FirstAt: "2026-03-07T08:00", LocalTime: "08:00", Timezone: "America/New_York"}
	want(t, *s.occurrence(ts("2026-03-07T13:00:00Z"), true), ts("2026-03-08T12:00:00Z"))
	s.LocalTime = "02:30"
	want(t, *s.occurrence(s.first().Unix(), true), ts("2026-03-09T06:30:00Z"))
	s.Frequency = "weekly"
	s.Weekdays = []int{1, 3}
	s.Timezone = "UTC"
	want(t, *s.occurrence(ts("2027-01-07T00:00:00Z"), false), ts("2027-01-06T02:30:00Z"))
	want(t, *s.occurrence(ts("2027-01-07T00:00:00Z"), true), ts("2027-01-11T02:30:00Z"))
}
func TestDurableDelivery(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "live.sqlite")
	db := database(t, path)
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
	cmd(t, db, "create_project", args{Name: "First"})
	cmd(t, db, "create_project", args{Name: "Second"})
	s := ruleSpec{Title: "review", FirstAt: "2026-01-01T09:00", LocalTime: "10:00", Timezone: "UTC", Frequency: "days", Interval: 2, Board: true, Webhooks: []string{receiver.URL + "/ok", receiver.URL + "/retry"}}
	cmd(t, db, "save_rule", args{ProjectID: 1, Enabled: true, Rule: &s})
	s.Frequency = "weekly"
	s.Weekdays = []int{1}
	s.Timezone = "Asia/Tokyo"
	s.Webhooks = nil
	cmd(t, db, "save_rule", args{ProjectID: 2, Enabled: true, Rule: &s})
	s.Frequency = "once"
	cmd(t, db, "save_rule", args{ProjectID: 2, Enabled: false, Rule: &s})
	tick := ts("2026-01-10T10:01:00Z")
	// Simulate a process crash after enqueue but before sending.
	_, err := transaction(db, func(q query) any { return q.enqueue(tick) })
	must(t, err)
	count(t, db, "SELECT count(*) FROM delivery WHERE attempts=0", 4)
	count(t, db, "SELECT count(*) FROM delivery WHERE due=unixepoch('2026-01-09 10:00:00')", 3)
	count(t, db, "SELECT count(*) FROM delivery WHERE due=unixepoch('2026-01-05 01:00:00')", 1)
	must(t, db.Close())
	db = database(t, path)
	engine := scheduler{db, true, func() {}}
	must(t, engine.tick(context.Background(), tick))
	count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND attempts=1", 3)
	count(t, db, "SELECT count(*) FROM delivery WHERE last_result='HTTP 503'", 1)
	// Online backup while a single failed target has a pending retry.
	backup := filepath.Join(dir, "snapshot.sqlite")
	restored := filepath.Join(dir, "restored.sqlite")
	must(t, copyDB(path, backup))
	if copyDB(path, backup) == nil {
		t.Fatal("overwrote backup")
	}
	must(t, db.Close())
	must(t, copyDB(backup, restored))
	db = database(t, restored)
	engine.db = db
	must(t, engine.tick(context.Background(), tick+3))
	must(t, engine.tick(context.Background(), tick+6))
	must(t, engine.tick(context.Background(), tick+60))
	must(t, verifyDB(db))
	count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND attempts=2", 1)
	count(t, db, "SELECT count(DISTINCT event_id) FROM delivery", 2)
	mu.Lock()
	defer mu.Unlock()
	want(t, len(seen["/ok"]), 1)
	want(t, len(seen["/retry"]), 2)
	want(t, seen["/ok"][0], seen["/retry"][1])
	want(t, seen["/retry"][0], seen["/retry"][1])
}
func TestImportRoundTrip(t *testing.T) {
	source := fresh(t)
	cmd(t, source, "create_project", args{Name: "synthetic"})
	cmd(t, source, "create_tasks", args{ProjectID: 1, Tasks: []taskInput{{Title: "before"}, {Title: "after", DependsOnIndexes: []int{1}}}})
	claim := cmd(t, source, "claim_task", args{TaskID: 1, Version: i(1), Assignee: str("tester")})
	a := args{TaskID: 1, ClaimToken: claim.str("claimToken"), Detail: "review", BlockingTaskIDs: []int64{2}, Status: "IN_PROGRESS", Summary: "summary", CommitRef: "example", VerificationResults: []verification{{Name: "smoke", Result: "PASSED"}}}
	cmd(t, source, "block_task", a)
	cmd(t, source, "update_task_status", a)
	cmd(t, source, "complete_task", a)
	cmd(t, source, "submit_knowledge_draft", args{ProjectID: 1, Title: "Decision", Kind: "DECISION", Content: "Result", SourceTaskID: i(1)})
	snap := snapshot{Format: "tracker-h2-v1", Tables: map[string][]row{}}
	_, err := transaction(source, func(q query) any {
		for _, spec := range strings.Split(strings.TrimSpace(columns), "\n") {
			table, names, _ := strings.Cut(spec, " ")
			items := []row{}
			for _, r := range q.rows("SELECT " + names + " FROM " + table) {
				v := row{}
				for _, k := range strings.Split(names, ",") {
					v[k] = r[camel(k)]
				}
				items = append(items, v)
			}
			snap.Tables[table] = items
		}
		return nil
	})
	must(t, err)
	data, err := json.Marshal(snap)
	must(t, err)
	target := fresh(t)
	_, err = ingest(target, bytes.NewReader(data))
	must(t, err)
	count(t, target, "SELECT count(*) FROM task_completion_verification v JOIN task_completion_evidence e ON e.id=v.evidence_id JOIN project_knowledge k ON e.task_id=k.source_task_id WHERE v.result='PASSED' AND k.kind='DECISION'", 1)
	count(t, target, "SELECT count(*) FROM task_block_dependency WHERE blocking_task_id=2", 1)
	if _, err = ingest(target, bytes.NewReader(data)); err == nil {
		t.Fatal("second import accepted")
	}
	broken := fresh(t)
	snap.Tables["task_log"][0]["task_id"] = 999
	data, err = json.Marshal(snap)
	must(t, err)
	if _, err = ingest(broken, bytes.NewReader(data)); err == nil {
		t.Fatal("orphan imported")
	}
	count(t, broken, "SELECT count(*) FROM project", 0)
}
func TestColdStartCoalescesUnsentEvents(t *testing.T) {
	path := filepath.Join(t.TempDir(), "cold.sqlite")
	db := database(t, path)
	cmd(t, db, "create_project", args{Name: "personal"})
	spec := ruleSpec{FirstAt: "2026-01-01T09:00", Frequency: "days", LocalTime: "09:00", Timezone: "UTC", Interval: 1, Board: true, Title: "Daily"}
	cmd(t, db, "save_rule", args{ProjectID: 1, Enabled: true, Rule: &spec})
	_, err := transaction(db, func(q query) any { return q.enqueue(spec.first().Unix()) })
	must(t, err)
	must(t, db.Close())
	db = database(t, path)
	engine := scheduler{db, false, func() {}}
	must(t, engine.tick(context.Background(), ts("2027-01-20T08:00:00Z")))
	count(t, db, "SELECT count(*) FROM delivery WHERE status='skipped'", 1)
	count(t, db, "SELECT count(*) FROM delivery WHERE status='sent' AND due=unixepoch('2027-01-19 09:00:00')", 1)
	count(t, db, "SELECT count(*) FROM rule WHERE next_at=unixepoch('2027-01-20 09:00:00')", 1)
}
func TestTokenCookie(t *testing.T) {
	db := fresh(t)
	s := server{db: db, token: "test-only"}
	h := s.handler()
	r := httptest.NewRequest("POST", "https://tracker.test/api/session", nil)
	r.Header.Set("X-Tracker", "1")
	r.Header.Set("Authorization", "Bearer test-only")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	want(t, w.Code, 200)
	cookies := w.Result().Cookies()
	want(t, len(cookies), 1)
	c := cookies[0]
	want(t, c.Secure && c.HttpOnly && c.SameSite == http.SameSiteStrictMode, true)
	r = httptest.NewRequest("GET", "https://tracker.test/api/projects", nil)
	r.AddCookie(c)
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	want(t, w.Code, 200)
}
func TestBrandUpgradeKeepsExistingDataAndPort(t *testing.T) {
	home := t.TempDir()
	old := filepath.Join(home, ".projtracker")
	current := filepath.Join(home, ".questcounter")
	want(t, dataHome(home), current)
	must(t, os.Mkdir(old, 0700))
	database(t, filepath.Join(old, "tracker.sqlite"))
	want(t, dataHome(home), old)
	t.Setenv("TRACKER_ADDR", "")
	addr, err := localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:18728")
	must(t, os.WriteFile(filepath.Join(old, "port"), []byte("18729\n"), 0600))
	addr, err = localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:18729")
	must(t, os.WriteFile(filepath.Join(old, "port"), []byte("0.0.0.0:90"), 0600))
	if _, err = localAddress(old); err == nil {
		t.Error("unexpected host from port file")
	}
	t.Setenv("TRACKER_ADDR", "127.0.0.1:9876")
	addr, err = localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:9876")
	must(t, os.Mkdir(current, 0700))
	database(t, filepath.Join(current, "tracker.sqlite"))
	want(t, dataHome(home), current)
}
