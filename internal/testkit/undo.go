package testkit

import (
	"database/sql"
	"errors"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/validation"
)

// Tracked runs a command as a browser tab and returns its undo ticket.
func Tracked(t *testing.T, db *sql.DB, op string, a command.Input) string {
	t.Helper()
	r, err := service(db, nil).Call(t.Context(), op, a, "browser")
	Must(t, err)
	k := r.Str("undoKey")
	if k == "" {
		t.Fatal("no reversal for", op)
	}
	return k
}

// Reverse checks whether a ticket can be redeemed by the given client.
func Reverse(t *testing.T, db *sql.DB, k, client, code string) {
	t.Helper()
	_, err := service(db, nil).Call(t.Context(), "undo", command.Input{UndoKey: k}, client)
	if code == "" {
		Must(t, err)
		return
	}
	var f validation.Error
	if !errors.As(err, &f) || f.Code != code {
		t.Fatalf("expected %s, got %v", code, err)
	}
}
