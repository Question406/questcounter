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

func Must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func Want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}

func Open(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, e := schema.Board.Open(path, true)
	Must(t, e)
	t.Cleanup(func() { db.Close() })
	return db
}

func Fresh(t *testing.T) *sql.DB { return Open(t, filepath.Join(t.TempDir(), "test.sqlite")) }
func Count(t *testing.T, db *sql.DB, s string, expected int) {
	t.Helper()
	var n int
	Must(t, db.QueryRow(s).Scan(&n))
	Want(t, n, expected)
}

func Call(t *testing.T, db *sql.DB, op string, in command.Input, policies ...tracker.Policy) storage.Row {
	t.Helper()
	out, err := service(db, policies).Call(t.Context(), op, in, "")
	Must(t, err)
	return out
}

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

func Unix(s string) int64 {
	v, e := time.Parse(time.RFC3339, s)
	if e != nil {
		panic(e)
	}
	return v.Unix()
}
