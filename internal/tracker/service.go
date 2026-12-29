// Package tracker coordinates board transactions across features.
package tracker

import (
	"context"
	"database/sql"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/undo"
	"github.com/Question406/questcounter/internal/validation"
)

// Product is the application name reported by the CLI and health endpoint.
const Product = "QuestCounter"

// Release defaults to the source version. Tagged builds set it at link time.
var Release = "1.7.0"

// Service executes commands and consistent reads against one board.
type Service struct {
	db     *sql.DB
	policy Policy
}

// New binds a database to the host's policy.
func New(db *sql.DB, policy Policy) *Service {
	return &Service{db: db, policy: policy}
}

// RunScheduler runs this board's delivery worker until cancellation.
func (s *Service) RunScheduler(ctx context.Context, notify func()) {
	reminders.NewWorker(s.db, s.policy.LocalHooks, notify).Run(ctx)
}

// Call executes one command. Network I/O for channel probes stays outside SQL.
func (s *Service) Call(ctx context.Context, op string, a command.Input, session string) (storage.Row, error) {
	if op == "test_channel" {
		return reminders.TestChannel(ctx, s.db, s.policy.LocalHooks, a)
	}
	return storage.Transact(ctx, s.db, func(tx storage.Tx) storage.Row {
		q := boardTx{Tx: tx, policy: s.policy}
		switch op {
		case "check_claim":
			return storage.Row{"valid": q.tasks().CheckClaim(a.TaskID, a.ClaimToken)}
		case "preview_rule":
			validation.Require(a.Rule != nil, 422, "rule")
			return storage.Row{"runs": a.Rule.Preview(time.Now().Unix())}
		case "undo":
			return undo.Reverse(tx, session, a.UndoKey)
		}
		return undo.Record(tx, op, a, session, func() storage.Row { return q.command(op, a) })
	})
}
