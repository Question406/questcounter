// Package tracker coordinates board operations, transactions and reminder delivery.
package tracker

import (
	"context"
	"database/sql"
	"maps"
)

const Product = "QuestCounter"
const Release = "1.5.1"

// Config holds server policy shared by all clients.
type Config struct {
	Token, DefaultAssignee, SharedDetailsOwner string
	LocalHooks, Paused                         bool
}

func NewServer(db *sql.DB, cfg Config) *Server {
	return &Server{db: db, token: cfg.Token, localHooks: cfg.LocalHooks, paused: cfg.Paused, defaultAssignee: cfg.DefaultAssignee, sharedDetailsOwner: cfg.SharedDetailsOwner}
}

// RunScheduler starts the single delivery worker for this server.
func (s *Server) RunScheduler(ctx context.Context) {
	scheduler{s.db, s.localHooks, s.events.Notify}.run(ctx)
}

// Tools provides a copy of the command catalog for CLI discovery.
func Tools() map[string]string { return maps.Clone(operations) }
