package reminders

import (
	"fmt"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Enqueue a single catch-up event and advance its cursor in the same commit.
func Enqueue(q storage.Tx, ts int64) bool {
	due := q.Rows("SELECT * FROM rule WHERE enabled=1 AND next_at<=?", ts)
	for _, r := range due {
		s := DecodeRule(r.Str("spec"))
		occ := s.Occurrence(ts, false)
		if occ == nil {
			continue
		}
		// A crash between enqueue and first attempt must not cause two catch-up sends.
		q.Run("UPDATE delivery SET status='skipped',retry_at=NULL WHERE rule_id=? AND status='pending' AND attempts=0 AND due<?", r["id"], *occ)
		event := fmt.Sprintf("pt-%d-%d", r.Num("id"), *occ)
		targets := resolved(q, s).Webhooks
		if s.Board {
			targets = append([]string{"board"}, targets...)
		}
		for _, target := range targets {
			q.Run("INSERT INTO delivery(rule_id,event_id,title,due,target,retry_at,channel_name) VALUES(?,?,?,?,?,?,(SELECT name FROM channel WHERE target=?)) ON CONFLICT(event_id,target) DO NOTHING", r["id"], event, s.Title, *occ, target, ts, target)
		}
		q.Run("UPDATE rule SET next_at=? WHERE id=?", s.Occurrence(ts, true), r["id"])
	}
	return len(due) > 0
}

// Any schedule edit invalidates old pending occurrences, including retries.
func reconcile(q storage.Tx, id int64, s schedule.Spec, changed bool) {
	for _, d := range q.Rows("SELECT id,target FROM delivery WHERE rule_id=? AND status IN ('pending','sending')", id) {
		if changed || !s.Includes(d.Str("target")) {
			cancelDelivery(q, d.Num("id"))
		}
	}
}

func cancelDelivery(q storage.Tx, id int64) {
	q.Run("UPDATE delivery SET status='cancelled',retry_at=NULL,last_result='cancelled' WHERE id=?", id)
}

// DeliveryAction cancels or retries a pending send at its expected attempt count.
func DeliveryAction(q storage.Tx, pid int64, a command.Input) storage.Row {
	d := q.One("SELECT d.*,r.enabled FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE d.id=? AND r.project_id=? AND d.status='pending' AND d.target<>'board'", a.DeliveryID, pid)
	validation.Require(d.Num("attempts") == a.Attempts, 409, "conflict")
	if a.Status == "cancel" {
		cancelDelivery(q, a.DeliveryID)
	} else {
		validation.Require(a.Status == "retry" && d.Num("enabled") == 1, 422, "transition")
		q.Run("UPDATE delivery SET retry_at=unixepoch() WHERE id=?", a.DeliveryID)
	}
	return storage.Row{"ok": true}
}

// A stale target is cancelled in the same transaction that inspected it.
// An empty reservation means that the queue has no more due work.
type reservation struct {
	delivery  storage.Row
	cancelled bool
}

func reserve(q storage.Tx, ts int64) reservation {
	rows := q.Rows("SELECT d.*,r.project_id,r.spec FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE r.enabled=1 AND d.status='pending' AND d.target<>'board' AND d.retry_at<=? ORDER BY d.retry_at,d.id LIMIT 1", ts)
	if len(rows) == 0 {
		return reservation{}
	}
	d := rows[0]
	if !resolved(q, DecodeRule(d.Str("spec"))).Includes(d.Str("target")) {
		cancelDelivery(q, d.Num("id"))
		return reservation{cancelled: true}
	}
	q.Run("UPDATE delivery SET status='sending' WHERE id=?", d["id"])
	return reservation{delivery: d}
}
