package tracker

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

	"github.com/Question406/questcounter/internal/schedule"
)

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
func decodeRule(raw string) schedule.Spec {
	var s schedule.Spec
	check(json.Unmarshal([]byte(raw), &s))
	return s
}
func (q query) saveRule(pid int64, a args, local bool) row {
	require(a.Rule != nil, 422, "rule")
	s := *a.Rule
	s.Title = text(s.Title, 200)
	if s.TaskID != 0 {
		t := q.one("SELECT * FROM task WHERE id=? AND project_id=? AND status<>'DONE' AND cancelled=0", s.TaskID, pid)
		version(a.TaskVersion, t.num("version"))
		s.Relative(t.str("due"))
	}
	s.ValidateTime()
	first := s.First()

	var old schedule.Spec
	var next any = first.Unix()
	if (s.Align || a.FutureOnly) && a.RuleID == 0 {
		upcoming := s.Occurrence(time.Now().Unix(), true)
		require(upcoming != nil, 422, "past")
		next = *upcoming
	}
	changed := false
	if a.RuleID > 0 {
		q.requireEditableAlert(a.RuleID)
		if s.TaskID != 0 {
			// Fixed-time captures cannot also track a different task's deadline.
			require(q.number("SELECT count(*) FROM task_alert WHERE rule_id=?", a.RuleID) == 0, 409, "locked")
		}
		r := q.one("SELECT * FROM rule WHERE id=? AND project_id=?", a.RuleID, pid)
		version(a.Version, r.num("version"))
		require(r.num("archived") == 0, 422, "archived")
		old = decodeRule(r.str("spec"))
		// Editing a title, target or enabled flag never replays a finished occurrence.
		changed = !s.SameSchedule(old)
		if !changed && !(a.Enabled && r.num("enabled") == 0) {
			next = r["nextAt"]
		} else {
			next = s.Occurrence(time.Now().Unix(), true)
		}
	}
	q.validateChannels(&s, old, local)
	spec, e := json.Marshal(s)
	check(e)
	id := a.RuleID
	if id == 0 {
		id = q.exec("INSERT INTO rule(project_id,title,spec,enabled,next_at) VALUES(?,?,?,?,?)", pid, s.Title, string(spec), a.Enabled, next)
	} else {
		q.reconcile(id, q.resolved(s), changed)
		q.exec("UPDATE rule SET suspended=0,title=?,spec=?,enabled=?,next_at=?,version=version+1 WHERE id=?", s.Title, string(spec), a.Enabled, next, id)
	}
	return row{"id": id, "nextAt": next}
}
func mask(i int, raw string) string {
	u, _ := url.Parse(raw)
	return fmt.Sprintf("#%d %s", i+1, u.Host)
}
func (q query) reminders(pid int64) row {
	list := q.rows(`SELECT r.*,a.task_id capture_id,a.closed capture_closed
 FROM rule r LEFT JOIN task_alert a ON a.rule_id=r.id
 WHERE r.project_id=? AND coalesce(a.person,'')='' ORDER BY r.id DESC`, pid)
	for _, r := range list {
		s := decodeRule(r.str("spec"))
		if r["captureId"] != nil {
			r["inboxOnly"] = s.Board && len(s.Webhooks) == 0 && len(s.ChannelIDs) == 0
		}
		s.Webhooks = nil
		r["spec"] = s
	}
	// Keep outstanding retries actionable even after the normal history window.
	logs := q.rows(`WITH recent AS (SELECT d.id FROM delivery d JOIN rule r ON d.rule_id=r.id WHERE r.project_id=? ORDER BY d.id DESC LIMIT 200)
 SELECT d.*,a.task_id FROM delivery d JOIN rule r ON d.rule_id=r.id
 LEFT JOIN task_alert a ON a.rule_id=r.id AND a.person<>''
 WHERE r.project_id=? AND (d.id IN recent OR d.status IN ('pending','sending')) ORDER BY d.id DESC`, pid, pid)
	for _, d := range logs {
		if d["target"] != "board" {
			u, _ := url.Parse(d.str("target"))
			d["target"] = d.str("channelName")
			if d["target"] == "" {
				d["target"] = "Webhook · " + u.Host
			}
		}
	}
	return row{"rules": list, "deliveries": logs}
}

// Enqueue a single catch-up event and advance its cursor in the same commit.
func (q query) enqueue(ts int64) bool {
	due := q.rows("SELECT * FROM rule WHERE enabled=1 AND next_at<=?", ts)
	for _, r := range due {
		s := decodeRule(r.str("spec"))
		occ := s.Occurrence(ts, false)
		if occ == nil {
			continue
		}
		// A crash between enqueue and first attempt must not cause two catch-up sends.
		q.exec("UPDATE delivery SET status='skipped',retry_at=NULL WHERE rule_id=? AND status='pending' AND attempts=0 AND due<?", r["id"], *occ)
		event := fmt.Sprintf("pt-%d-%d", r.num("id"), *occ)
		targets := q.resolved(s).Webhooks
		if s.Board {
			targets = append([]string{"board"}, targets...)
		}
		for _, target := range targets {
			q.exec("INSERT INTO delivery(rule_id,event_id,title,due,target,retry_at,channel_name) VALUES(?,?,?,?,?,?,(SELECT name FROM channel WHERE target=?)) ON CONFLICT(event_id,target) DO NOTHING", r["id"], event, s.Title, *occ, target, ts, target)
		}
		q.exec("UPDATE rule SET next_at=? WHERE id=?", s.Occurrence(ts, true), r["id"])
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

// Any schedule edit invalidates old pending occurrences, including retries.
func (q query) reconcile(id int64, s schedule.Spec, changed bool) {
	for _, d := range q.rows("SELECT id,target FROM delivery WHERE rule_id=? AND status IN ('pending','sending')", id) {
		if changed || !s.Includes(d.str("target")) {
			q.cancelDelivery(d.num("id"))
		}
	}
}
func (q query) cancelDelivery(id int64) {
	q.exec("UPDATE delivery SET status='cancelled',retry_at=NULL,last_result='cancelled' WHERE id=?", id)
}

// Inbox deliveries and the schedule cursor advance without waiting for HTTP.
func (s scheduler) prepare(ts int64) error {
	changed, err := transaction(s.db, func(q query) any {
		created := q.enqueue(ts)
		if q.number("SELECT count(*) FROM delivery WHERE snooze_until<=?", ts) > 0 {
			q.exec("UPDATE delivery SET snooze_until=NULL WHERE snooze_until<=?", ts)
			created = true
		}
		res, e := q.Exec("UPDATE delivery SET status='sent',attempts=attempts+1,last_result='OK',sent_at=?,retry_at=NULL WHERE target='board' AND status='pending' AND retry_at<=? AND rule_id IN (SELECT id FROM rule WHERE enabled=1 AND json_extract(spec,'$.board')=1)", ts, ts)
		check(e)
		n, e := res.RowsAffected()
		check(e)
		return created || n > 0
	})
	if changed == true {
		s.notify()
	}
	return err
}

// Reserve one request at a time. No stale batch can start a new send after a pause.
func (s scheduler) dispatch(ctx context.Context, ts int64) error {
	for n := 0; n < 50 && ctx.Err() == nil; n++ {
		result, err := transaction(s.db, func(q query) any {
			rows := q.rows("SELECT d.*,r.project_id,r.spec FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE r.enabled=1 AND d.status='pending' AND d.target<>'board' AND d.retry_at<=? ORDER BY d.retry_at,d.id LIMIT 1", ts)
			if len(rows) == 0 {
				return nil
			}
			d := rows[0]
			if !q.resolved(decodeRule(d.str("spec"))).Includes(d.str("target")) {
				q.cancelDelivery(d.num("id"))
				return false
			}
			q.exec("UPDATE delivery SET status='sending' WHERE id=?", d["id"])
			return d
		})
		if err != nil || result == nil {
			return err
		}
		s.notify()
		d, ok := result.(row)
		if !ok {
			continue
		}
		sent, msg := s.send(ctx, d)
		status := "pending"
		var at, retry any
		if sent {
			status = "sent"
			at = ts
		} else {
			retry = ts + min(3600, int64(5)<<min(d.num("attempts"), 10))
		}
		_, err = s.db.Exec("UPDATE delivery SET attempts=attempts+1,status=?,last_result=?,sent_at=?,retry_at=? WHERE id=? AND (status='sending' OR (status='cancelled' AND ?))", status, msg, at, retry, d["id"], sent)
		if err != nil {
			return err
		}
		s.notify()
	}
	return nil
}
func (s scheduler) tick(ctx context.Context, ts int64) error {
	if err := s.prepare(ts); err != nil {
		return err
	}
	return s.dispatch(ctx, ts)
}
func (s scheduler) run(ctx context.Context) {
	// The process owns an exclusive directory lock. Unfinished sends may be retried with the same event ID.
	if _, err := s.db.Exec("UPDATE delivery SET status='pending' WHERE status='sending'"); err != nil {
		log.Print(err)
	}
	ready := make(chan struct{}, 1)
	done := make(chan struct{})
	go func() {
		defer close(done)
		for range ready {
			if err := s.dispatch(ctx, time.Now().Unix()); err != nil {
				log.Print(err)
			}
		}
	}()
	defer func() { close(ready); <-done }()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for ctx.Err() == nil {
		if err := s.prepare(time.Now().Unix()); err != nil {
			log.Print(err)
		}
		select {
		case ready <- struct{}{}:
		default:
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
