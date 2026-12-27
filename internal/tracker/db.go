package tracker

import (
	"context"
	"database/sql"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tasks"
)

// Policy is supplied by the host and never decoded from command JSON.
type Policy struct {
	DefaultAssignee, SharedDetailsOwner string
	Paused, LocalHooks                  bool
}

type query struct {
	storage.Tx
	policy Policy
}

func transaction(db *sql.DB, fn func(query) any) (any, error) {
	return storage.Transact(context.Background(), db, func(tx storage.Tx) any { return fn(query{Tx: tx}) })
}

func (q query) tasks() tasks.Board {
	return tasks.Board{Tx: q.Tx, DefaultAssignee: q.policy.DefaultAssignee, SharedDetailsOwner: q.policy.SharedDetailsOwner}
}
