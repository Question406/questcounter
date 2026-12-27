// Package testkit sets up synthetic boards for integration tests across packages.
package testkit

import (
	"database/sql"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/internal/validation"
)

// Must fails the calling test if err is non-nil.
func Must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

// Want compares values and reports the caller on a mismatch.
func Want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}

// Open opens or upgrades a test file and registers cleanup.
func Open(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, e := schema.Board.Open(path, true)
	Must(t, e)
	t.Cleanup(func() { Must(t, db.Close()) })
	return db
}

// Fresh gives a test its own temporary board.
func Fresh(t *testing.T) *sql.DB { return Open(t, filepath.Join(t.TempDir(), "test.sqlite")) }

// Count checks a single integer returned by a SQL assertion.
func Count(t *testing.T, db *sql.DB, s string, expected int) {
	t.Helper()
	var n int
	Must(t, db.QueryRow(s).Scan(&n))
	Want(t, n, expected)
}

// Call runs a command with loopback test hooks enabled and requires success.
func Call(t *testing.T, db *sql.DB, op string, in command.Input, policies ...tracker.Policy) storage.Row {
	t.Helper()
	out, err := service(db, policies).Call(t.Context(), op, in, "")
	Must(t, err)
	return out
}

// Rejects checks for the expected public validation code.
func Rejects(t *testing.T, db *sql.DB, op string, in command.Input, code string, policies ...tracker.Policy) {
	t.Helper()
	_, err := service(db, policies).Call(t.Context(), op, in, "")
	var v validation.Error
	if !errors.As(err, &v) || v.Code != code {
		t.Fatalf("%s: got %v, want %s", op, err, code)
	}
}

func service(db *sql.DB, policies []tracker.Policy) *tracker.Service {
	var policy tracker.Policy
	if len(policies) > 0 {
		policy = policies[0]
	}
	policy.LocalHooks = true
	return tracker.New(db, policy)
}

// Unix parses an RFC 3339 fixture time into seconds since the epoch.
func Unix(s string) int64 {
	v, e := time.Parse(time.RFC3339, s)
	if e != nil {
		panic(e)
	}
	return v.Unix()
}
