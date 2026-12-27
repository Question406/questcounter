package reminders

import (
	"context"
	"database/sql"
	"log"
	"time"

	"github.com/Question406/questcounter/internal/storage"
)

// Worker prepares inbox events independently of outbound webhook I/O.
type Worker struct {
	db     *sql.DB
	local  bool
	notify func()
}

// NewWorker binds the inbox and outbound queue to the same board.
func NewWorker(db *sql.DB, local bool, notify func()) *Worker {
	return &Worker{db: db, local: local, notify: notify}
}

// Prepare advances inbox deliveries and the schedule cursor without waiting for HTTP.
func (s *Worker) Prepare(ctx context.Context, ts int64) error {
	changed, err := storage.Transact(ctx, s.db, func(q storage.Tx) bool {
		created := Enqueue(q, ts)
		if q.Number("SELECT count(*) FROM delivery WHERE snooze_until<=?", ts) > 0 {
			q.Run("UPDATE delivery SET snooze_until=NULL WHERE snooze_until<=?", ts)
			created = true
		}
		n := q.Affected("UPDATE delivery SET status='sent',attempts=attempts+1,last_result='OK',sent_at=?,retry_at=NULL WHERE target='board' AND status='pending' AND retry_at<=? AND rule_id IN (SELECT id FROM rule WHERE enabled=1 AND json_extract(spec,'$.board')=1)", ts, ts)
		return created || n > 0
	})
	if changed {
		s.notify()
	}
	return err
}

// Reserve one request at a time. No stale batch can start a new send after a pause.
func (s *Worker) dispatch(ctx context.Context, ts int64) error {
	for n := 0; n < 50 && ctx.Err() == nil; n++ {
		item, err := storage.Transact(ctx, s.db, func(q storage.Tx) reservation { return reserve(q, ts) })
		if err != nil {
			return err
		}
		if item.cancelled {
			s.notify()
			continue
		}
		d := item.delivery
		if d == nil {
			return nil
		}
		s.notify()
		sent, msg := send(ctx, s.local, d)
		status := "pending"
		var at, retry any
		if sent {
			status = "sent"
			at = ts
		} else {
			retry = ts + min(3600, int64(5)<<min(d.Num("attempts"), 10))
		}
		_, err = s.db.Exec("UPDATE delivery SET attempts=attempts+1,status=?,last_result=?,sent_at=?,retry_at=? WHERE id=? AND (status='sending' OR (status='cancelled' AND ?))", status, msg, at, retry, d["id"], sent)
		if err != nil {
			return err
		}
		s.notify()
	}
	return nil
}

// Tick runs a single inbox pass and drains the pending webhook batch.
func (s *Worker) Tick(ctx context.Context, ts int64) error {
	if err := s.Prepare(ctx, ts); err != nil {
		return err
	}
	return s.dispatch(ctx, ts)
}

// Run recovers unfinished deliveries and processes due rules until cancellation.
func (s *Worker) Run(ctx context.Context) {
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
		if err := s.Prepare(ctx, time.Now().Unix()); err != nil {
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
