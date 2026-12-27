package tracker

import (
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tasks"
)

// Policy is supplied by the host and never decoded from command JSON.
type Policy struct {
	DefaultAssignee, SharedDetailsOwner string
	Paused, LocalHooks                  bool
}

// boardTx combines the current transaction with policy supplied by the host.
type boardTx struct {
	storage.Tx
	policy Policy
}

func (q boardTx) tasks() tasks.Board {
	return tasks.Board{Tx: q.Tx, DefaultAssignee: q.policy.DefaultAssignee, SharedDetailsOwner: q.policy.SharedDetailsOwner}
}
