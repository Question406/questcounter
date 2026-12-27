package storage

import (
	"context"
	"database/sql"
	"errors"
	"testing"

	"github.com/Question406/questcounter/internal/validation"
)

func closeDB(t testing.TB, db *sql.DB) {
	t.Helper()
	if err := db.Close(); err != nil {
		t.Error(err)
	}
}

func testDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { closeDB(t, db) })
	if _, err := db.Exec("CREATE TABLE item(id INTEGER PRIMARY KEY)"); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestTransactRollsBackFailures(t *testing.T) {
	db := testDB(t)
	for _, tc := range []struct {
		name   string
		reject func(Tx)
	}{
		{"validation", func(Tx) { validation.Require(false, 409, "conflict") }},
		{"constraint", func(tx Tx) { tx.Run("INSERT INTO item VALUES(1)") }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			result, err := Transact(t.Context(), db, func(tx Tx) int {
				tx.Run("INSERT INTO item VALUES(1)")
				tc.reject(tx)
				return 2
			})
			if err == nil || result != 0 {
				t.Fatalf("result %v, error %v", result, err)
			}
			n, err := Transact(t.Context(), db, func(tx Tx) int64 { return tx.Number("SELECT count(*) FROM item") })
			if err != nil || n != 0 {
				t.Fatalf("count after rollback %d, error %v", n, err)
			}
		})
	}
}

func TestTransactHonorsContextAndPropagatesUnexpectedPanics(t *testing.T) {
	db := testDB(t)
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := Transact(ctx, db, func(Tx) int { t.Fatal("cancelled transaction started"); return 0 })
	if !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
	bug := errors.New("unexpected panic")
	defer func() {
		if got := recover(); got != bug {
			t.Fatalf("panic %v, want %v", got, bug)
		}
	}()
	_, err = Transact(t.Context(), db, func(Tx) int { panic(bug) })
	t.Fatalf("unexpected panic was suppressed: %v", err)
}
