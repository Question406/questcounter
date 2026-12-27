package tracker

import (
	"context"
	"database/sql"

	"github.com/Question406/questcounter/internal/storage"
)

type query struct{ storage.Tx }

func transaction(db *sql.DB, fn func(query) any) (any, error) {
	return storage.Transact(context.Background(), db, func(tx storage.Tx) any { return fn(query{tx}) })
}
