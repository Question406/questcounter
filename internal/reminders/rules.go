// Package reminders owns notification rules, task alerts, the inbox and delivery retries.
package reminders

import (
	"encoding/json"
	"net/url"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// DecodeRule reads the schedule stored in a rule's spec column.
func DecodeRule(raw string) schedule.Spec {
	var s schedule.Spec
	storage.Must(json.Unmarshal([]byte(raw), &s))
	return s
}

// SaveRule updates the schedule and reconciles pending deliveries in one transaction.
func SaveRule(q storage.Tx, pid int64, a command.Input, local bool) storage.Row {
	validation.Require(a.Rule != nil, 422, "rule")
	s := *a.Rule
	s.Title = validation.Text(s.Title, 200)
	if s.TaskID != 0 {
		t := q.One("SELECT * FROM task WHERE id=? AND project_id=? AND status<>'DONE' AND cancelled=0", s.TaskID, pid)
		validation.Version(a.TaskVersion, t.Num("version"))
		s.Relative(t.Str("due"))
	}
	s.ValidateTime()
	first := s.First()

	var old schedule.Spec
	var next any = first.Unix()
	if (s.Align || a.FutureOnly) && a.RuleID == 0 {
		upcoming := s.Occurrence(time.Now().Unix(), true)
		validation.Require(upcoming != nil, 422, "past")
		next = *upcoming
	}
	changed := false
	if a.RuleID > 0 {
		requireEditableAlert(q, a.RuleID)
		if s.TaskID != 0 {
			// Fixed-time captures cannot also track a different task's deadline.
			validation.Require(q.Number("SELECT count(*) FROM task_alert WHERE rule_id=?", a.RuleID) == 0, 409, "locked")
		}
		r := q.One("SELECT * FROM rule WHERE id=? AND project_id=?", a.RuleID, pid)
		validation.Version(a.Version, r.Num("version"))
		validation.Require(r.Num("archived") == 0, 422, "archived")
		old = DecodeRule(r.Str("spec"))
		// Editing a title, target or enabled flag never replays a finished occurrence.
		changed = !s.SameSchedule(old)
		reactivated := a.Enabled && r.Num("enabled") == 0
		if changed || reactivated {
			next = s.Occurrence(time.Now().Unix(), true)
		} else {
			next = r["nextAt"]
		}
	}
	validateChannels(q, &s, old, local)
	spec, e := json.Marshal(s)
	storage.Must(e)
	id := a.RuleID
	if id == 0 {
		id = q.Run("INSERT INTO rule(project_id,title,spec,enabled,next_at) VALUES(?,?,?,?,?)", pid, s.Title, string(spec), a.Enabled, next)
	} else {
		reconcile(q, id, resolved(q, s), changed)
		q.Run("UPDATE rule SET suspended=0,title=?,spec=?,enabled=?,next_at=?,version=version+1 WHERE id=?", s.Title, string(spec), a.Enabled, next, id)
	}
	return storage.Row{"id": id, "nextAt": next}
}

// List returns project rules and recent deliveries, including older outstanding retries.
func List(q storage.Tx, pid int64) storage.Row {
	list := q.Rows(`SELECT r.*,a.task_id capture_id,a.closed capture_closed
 FROM rule r LEFT JOIN task_alert a ON a.rule_id=r.id
 WHERE r.project_id=? AND coalesce(a.person,'')='' ORDER BY r.id DESC`, pid)
	for _, r := range list {
		s := DecodeRule(r.Str("spec"))
		if r["captureId"] != nil {
			r["inboxOnly"] = s.Board && len(s.Webhooks) == 0 && len(s.ChannelIDs) == 0
		}
		s.Webhooks = nil
		r["spec"] = s
	}
	// Keep outstanding retries actionable even after the normal history window.
	logs := q.Rows(`WITH recent AS (SELECT d.id FROM delivery d JOIN rule r ON d.rule_id=r.id WHERE r.project_id=? ORDER BY d.id DESC LIMIT 200)
 SELECT d.*,a.task_id FROM delivery d JOIN rule r ON d.rule_id=r.id
 LEFT JOIN task_alert a ON a.rule_id=r.id AND a.person<>''
 WHERE r.project_id=? AND (d.id IN recent OR d.status IN ('pending','sending')) ORDER BY d.id DESC`, pid, pid)
	for _, d := range logs {
		if d["target"] != "board" {
			u, _ := url.Parse(d.Str("target"))
			d["target"] = d.Str("channelName")
			if d["target"] == "" {
				d["target"] = "Webhook · " + u.Host
			}
		}
	}
	return storage.Row{"rules": list, "deliveries": logs}
}

// SetRuleState pauses, resumes or archives a rule at its expected version.
func SetRuleState(q storage.Tx, pid int64, a command.Input) storage.Row {
	requireEditableAlert(q, a.RuleID)
	r := q.One("SELECT * FROM rule WHERE project_id=? AND id=?", pid, a.RuleID)
	validation.Version(a.Version, r.Num("version"))
	next := r["nextAt"]
	if a.Enabled {
		validation.Require(!a.Archived, 422, "archived")
		s := DecodeRule(r.Str("spec"))
		if s.TaskID != 0 {
			q.One("SELECT id FROM task WHERE id=? AND status<>'DONE' AND cancelled=0 AND due<>''", s.TaskID)
		}
		next = s.Occurrence(time.Now().Unix(), true)
	}
	if a.Archived {
		q.Run("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE rule_id=? AND status IN ('pending','sending')", a.RuleID)
	}
	q.Run("UPDATE rule SET suspended=0,enabled=?,archived=?,next_at=?,version=version+1 WHERE id=?", a.Enabled, a.Archived, next, a.RuleID)
	return storage.Row{"id": a.RuleID}
}
