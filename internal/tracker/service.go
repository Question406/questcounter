// Package tracker coordinates board transactions across features.
package tracker

import (
	"context"
	"crypto/rand"
	"database/sql"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

const Product = "QuestCounter"
const Release = "1.5.1"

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
	scheduler{db: s.db, local: s.policy.LocalHooks, notify: notify}.run(ctx)
}

// Call executes one command. Network I/O for channel probes stays outside SQL.
func (s *Service) Call(ctx context.Context, op string, a command.Input, session string) (storage.Row, error) {
	if op == "test_channel" {
		return s.testChannel(ctx, a)
	}
	return storage.Transact(ctx, s.db, func(tx storage.Tx) storage.Row {
		q := query{Tx: tx, policy: s.policy}
		switch op {
		case "check_claim":
			return storage.Row{"valid": q.Number("SELECT count(*) FROM task WHERE id=? AND claim_hash=?", a.TaskID, hash(a.ClaimToken)) == 1}
		case "preview_rule":
			if a.Rule != nil {
				return storage.Row{"runs": a.Rule.Preview(time.Now().Unix())}
			}
		case "undo":
			return q.undo(session, a.UndoKey)
		}
		return q.withUndo(op, a, session)
	})
}

func (s *Service) testChannel(ctx context.Context, a command.Input) (storage.Row, error) {
	target, err := storage.Transact(ctx, s.db, func(q storage.Tx) string {
		channel := q.One("SELECT * FROM channel WHERE id=? AND enabled=1", a.ChannelID)
		validation.Version(a.Version, channel.Num("version"))
		validateHook(channel.Str("target"), s.policy.LocalHooks)
		return channel.Str("target")
	})
	if err != nil {
		return nil, err
	}
	ok, msg := (scheduler{local: s.policy.LocalHooks}).send(ctx, storage.Row{"title": "QuestCounter test", "target": target, "eventId": "test-" + rand.Text(), "due": time.Now().Unix()})
	return storage.Row{"ok": ok, "result": msg}, nil
}
