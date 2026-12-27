package storage

import (
	"context"
	"database/sql"
	"errors"

	"github.com/Question406/questcounter/internal/validation"
)

// Tx keeps all statements for an operation on one connection and context.
type Tx struct {
	tx  *sql.Tx
	ctx context.Context
}

type failure struct{ err error }

// Must aborts the current transaction on a storage or encoding error.
func Must(err error) {
	if err != nil {
		panic(failure{err})
	}
}

// Transact commits the complete operation or returns a zero value and its
// error. Only explicit storage and validation failures are recoverable.
func Transact[T any](ctx context.Context, db *sql.DB, fn func(Tx) T) (out T, err error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return out, err
	}
	defer func() {
		// Committed or context-cancelled transactions are already closed.
		if rollbackErr := tx.Rollback(); rollbackErr != nil && !errors.Is(rollbackErr, sql.ErrTxDone) {
			err = errors.Join(err, rollbackErr)
		}
	}()
	defer func() {
		switch problem := recover().(type) {
		case nil:
		case failure:
			err = problem.err
		case validation.Error:
			err = problem
		default:
			panic(problem)
		}
	}()
	value := fn(Tx{tx: tx, ctx: ctx})
	if err = tx.Commit(); err != nil {
		return out, err
	}
	return value, nil
}
