package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"time"
	_ "time/tzdata"
)

type ruleSpec struct {
	Title     string   `json:"title"`
	FirstAt   string   `json:"firstAt"` // local wall time, to the minute
	Frequency string   `json:"frequency"`
	Interval  int      `json:"interval"`
	Weekdays  []int    `json:"weekdays"`
	LocalTime string   `json:"localTime"`
	Timezone  string   `json:"timezone"`
	Board     bool     `json:"board"`
	Webhooks  []string `json:"webhooks"`
}

const wall = "2006-01-02T15:04"

func (s ruleSpec) first() time.Time {
	require(s.Timezone != "" && s.Timezone != "Local", 422, "timezone")
	loc, e := time.LoadLocation(s.Timezone)
	require(e == nil, 422, "timezone")
	t, e := time.ParseInLocation(wall, s.FirstAt, loc)
	require(e == nil && t.Format(wall) == s.FirstAt, 422, "date")
	return t
}

// Search calendar dates instead of adding 24h across DST. At most two weekly
// cycles or three interval boundaries are needed, even after years offline.
func (s ruleSpec) occurrence(at int64, forward bool) *int64 {
	first := s.first()
	start := first.Unix()
	if at < start {
		if forward {
			return &start
		}
		return nil
	}
	if s.Frequency == "once" {
		if forward {
			return nil
		}
		return &start
	}
	base := time.Unix(at, 0).In(first.Location())
	civil := func(t time.Time) int64 {
		return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC).Unix() / 86400
	}
	diff := int(civil(base) - civil(first))
	step := 1
	if s.Frequency == "days" {
		step = s.Interval
		diff -= diff % step
	}
	if !forward {
		step = -step
	}
	clock, _ := time.Parse("15:04", s.LocalTime)
	for i := 0; i < 16 && diff >= 0; i, diff = i+1, diff+step {
		day := time.Date(first.Year(), first.Month(), first.Day()+diff, 12, 0, 0, 0, first.Location())
		if s.Frequency == "weekly" && !slices.Contains(s.Weekdays, int(day.Weekday())) {
			continue
		}
		t := time.Date(day.Year(), day.Month(), day.Day(), clock.Hour(), clock.Minute(), 0, 0, day.Location())
		if t.Format("15:04") != s.LocalTime || civil(t)-civil(first) != int64(diff) {
			continue
		}
		ts := t.Unix()
		if ts > start && (ts > at) == forward && (diff > 0 || s.Frequency == "weekly") {
			return &ts
		}
	}
	if !forward {
		return &start
	}
	return nil
}
func validTarget(raw string, local bool) bool {
	u, e := url.Parse(raw)
	if e != nil || u.Host == "" || u.User != nil || u.Fragment != "" {
		return false
	}
	if local && u.Scheme == "http" && net.ParseIP(u.Hostname()).IsLoopback() {
		return true
	}
	return u.Scheme == "https" && slices.Contains(strings.Split(os.Getenv("TRACKER_WEBHOOK_HOSTS"), ","), u.Host)
}
func decodeRule(raw string) ruleSpec {
	var s ruleSpec
	check(json.Unmarshal([]byte(raw), &s))
	return s
}
func (q query) saveRule(pid int64, a args, local bool) row {
	require(a.Rule != nil, 422, "rule")
	s := *a.Rule
	s.Title = text(s.Title, 200)
	first := s.first()
	if s.Frequency == "once" && s.LocalTime == "" {
		s.LocalTime = first.Format("15:04")
	}
	if s.Weekdays == nil {
		s.Weekdays = []int{}
	}
	_, e := time.Parse("15:04", s.LocalTime)
	require(e == nil && len(s.LocalTime) == 5, 422, "date")
	require(s.Frequency == "once" || s.Frequency == "days" && s.Interval >= 1 && s.Interval <= 3650 || s.Frequency == "weekly" && len(s.Weekdays) > 0, 422, "frequency")
	for _, d := range s.Weekdays {
		require(d >= 0 && d <= 6, 422, "frequency")
	}
	require((s.Board || len(s.Webhooks) > 0) && len(s.Webhooks) <= 10, 422, "target")
	var old ruleSpec
	var next any = first.Unix()
	if a.RuleID > 0 {
		r := q.one("SELECT * FROM rule WHERE id=? AND project_id=?", a.RuleID, pid)
		version(a.Version, r.num("version"))
		old = decodeRule(r.str("spec"))
		// Editing a title, target or enabled flag never replays a finished occurrence.
		if old.FirstAt == s.FirstAt && old.Timezone == s.Timezone && old.Frequency == s.Frequency && old.Interval == s.Interval && old.LocalTime == s.LocalTime && slices.Equal(old.Weekdays, s.Weekdays) {
			next = r["nextAt"]
		}
	}
	for i, u := range s.Webhooks {
		for j, raw := range old.Webhooks {
			if u == mask(j, raw) {
				u = raw
				break
			}
		}
		require(validTarget(u, local) && !slices.Contains(s.Webhooks[:i], u), 422, "target")
		s.Webhooks[i] = u
	}
	spec, e := json.Marshal(s)
	check(e)
	id := a.RuleID
	if id == 0 {
		id = q.exec("INSERT INTO rule(project_id,title,spec,enabled,next_at) VALUES(?,?,?,?,?)", pid, s.Title, string(spec), a.Enabled, next)
	} else {
		q.exec("UPDATE rule SET title=?,spec=?,enabled=?,next_at=?,version=version+1 WHERE id=?", s.Title, string(spec), a.Enabled, next, id)
	}
	return row{"id": id, "nextAt": next}
}
func mask(i int, raw string) string {
	u, _ := url.Parse(raw)
	return fmt.Sprintf("#%d %s", i+1, u.Host)
}
func (q query) reminders(pid int64) row {
	list := q.rows("SELECT * FROM rule WHERE project_id=? ORDER BY id DESC", pid)
	for _, r := range list {
		s := decodeRule(r.str("spec"))
		for i, u := range s.Webhooks {
			s.Webhooks[i] = mask(i, u)
		}
		r["spec"] = s
	}
	logs := q.rows("SELECT d.* FROM delivery d JOIN rule r ON d.rule_id=r.id WHERE project_id=? ORDER BY d.id DESC LIMIT 200", pid)
	for _, d := range logs {
		if d["target"] != "board" {
			u, _ := url.Parse(d.str("target"))
			d["target"] = "Webhook · " + u.Host + " · " + hash(d.str("target"))[:6]
		}
	}
	return row{"rules": list, "deliveries": logs}
}

// Enqueue a single catch-up event and advance its cursor in the same commit.
func (q query) enqueue(ts int64) bool {
	due := q.rows("SELECT * FROM rule WHERE enabled=1 AND next_at<=?", ts)
	for _, r := range due {
		s := decodeRule(r.str("spec"))
		occ := s.occurrence(ts, false)
		if occ == nil {
			continue
		}
		// A crash between enqueue and first attempt must not cause two catch-up sends.
		q.exec("UPDATE delivery SET status='skipped',retry_at=NULL WHERE rule_id=? AND status='pending' AND attempts=0 AND due<?", r["id"], *occ)
		event := fmt.Sprintf("pt-%d-%d", r.num("id"), *occ)
		targets := s.Webhooks
		if s.Board {
			targets = append([]string{"board"}, targets...)
		}
		for _, target := range targets {
			q.exec("INSERT INTO delivery(rule_id,event_id,title,due,target,retry_at) VALUES(?,?,?,?,?,?) ON CONFLICT(event_id,target) DO NOTHING", r["id"], event, s.Title, *occ, target, ts)
		}
		q.exec("UPDATE rule SET next_at=? WHERE id=?", s.occurrence(ts, true), r["id"])
	}
	return len(due) > 0
}

type scheduler struct {
	db     *sql.DB
	local  bool
	notify func()
}

var hookClient = &http.Client{Timeout: 6 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (s scheduler) send(ctx context.Context, d row) (bool, string) {
	target := d.str("target")
	if target == "board" {
		return true, "OK"
	}
	if !validTarget(target, s.local) {
		return false, "target disabled"
	}
	body, _ := json.Marshal(row{"eventId": d["eventId"], "projectId": d["projectId"], "ruleId": d["ruleId"], "title": d["title"], "due": d["due"]})
	req, err := http.NewRequestWithContext(ctx, "POST", target, bytes.NewReader(body))
	if err != nil {
		return false, "invalid URL"
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", d.str("eventId"))
	resp, err := hookClient.Do(req)
	if err != nil {
		return false, "network error"
	}
	resp.Body.Close()
	return resp.StatusCode >= 200 && resp.StatusCode < 300, fmt.Sprintf("HTTP %d", resp.StatusCode)
}
func (s scheduler) tick(ctx context.Context, ts int64) error {
	var batch []row
	changed, err := transaction(s.db, func(q query) any {
		created := q.enqueue(ts)
		batch = q.rows("SELECT d.*,r.project_id FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE r.enabled=1 AND d.status='pending' AND d.retry_at<=? ORDER BY d.retry_at,d.id LIMIT 50", ts)
		return created
	})
	if err != nil {
		return err
	}
	if changed == true {
		s.notify()
	}
	for _, d := range batch {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		ok, message := s.send(ctx, d)
		state := "pending"
		var sent, retry any
		if ok {
			state = "sent"
			sent = ts
		} else {
			retry = ts + min(3600, int64(5)<<min(d.num("attempts"), 10))
		}
		_, err = s.db.Exec("UPDATE delivery SET attempts=attempts+1,status=?,last_result=?,sent_at=?,retry_at=? WHERE id=?", state, message, sent, retry, d["id"])
		if err != nil {
			return err
		}
		s.notify()
	}
	return nil
}
func (s scheduler) run(ctx context.Context) {
	for ctx.Err() == nil {
		if e := s.tick(ctx, time.Now().Unix()); e != nil && ctx.Err() == nil {
			log.Print(e)
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Second):
		}
	}
}
