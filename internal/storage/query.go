package storage

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/validation"
)

// Row is a dynamic query result with JSON field names.
type Row map[string]any

// Affected returns the number of rows modified by a statement.
func (q Tx) Affected(s string, args ...any) int64 {
	result, err := q.tx.ExecContext(q.ctx, s, args...)
	Must(err)
	n, err := result.RowsAffected()
	Must(err)
	return n
}

// Run executes a statement and returns the last insert ID.
func (q Tx) Run(s string, args ...any) int64 {
	res, e := q.tx.ExecContext(q.ctx, s, args...)
	Must(e)
	id, e := res.LastInsertId()
	Must(e)
	return id
}

// ColumnName maps a SQL column to its key in a JSON response.
func ColumnName(s string) string {
	p := strings.Split(s, "_")
	for i := 1; i < len(p); i++ {
		if len(p[i]) > 0 {
			p[i] = strings.ToUpper(p[i][:1]) + p[i][1:]
		}
	}
	return strings.Join(p, "")
}

// Rows returns an empty slice for an empty result, so JSON clients always receive an array.
func (q Tx) Rows(s string, args ...any) []Row {
	rows, e := q.tx.QueryContext(q.ctx, s, args...)
	Must(e)
	// Exhaustion closes the cursor and reports close errors through Rows.Err.
	// The defer releases it if a scan aborts the transaction early.
	defer func() { _ = rows.Close() }()
	names, e := rows.Columns()
	Must(e)
	for i, k := range names {
		names[i] = ColumnName(k)
	}
	result := []Row{}
	for rows.Next() {
		values := make([]any, len(names))
		ptr := make([]any, len(names))
		for i := range ptr {
			ptr[i] = &values[i]
		}
		Must(rows.Scan(ptr...))
		item := Row{}
		for i, k := range names {
			item[k] = values[i]
		}
		result = append(result, item)
	}
	Must(rows.Err())
	return result
}

// One requires at least one row and returns the first.
func (q Tx) One(s string, args ...any) Row {
	list := q.Rows(s, args...)
	validation.Require(len(list) > 0, 404, "not_found")
	return list[0]
}

// Number reads a single integer result.
func (q Tx) Number(s string, args ...any) int64 {
	var n int64
	Must(q.tx.QueryRowContext(q.ctx, s, args...).Scan(&n))
	return n
}

// Num reads an SQLite integer or returns zero for missing or non-integer values.
func (r Row) Num(k string) int64 { v, _ := r[k].(int64); return v }

// Str reads an SQLite string or returns an empty string for other values.
func (r Row) Str(k string) string { v, _ := r[k].(string); return v }

// Now returns the canonical timestamp for board records.
func Now() string { return time.Now().UTC().Format(time.RFC3339Nano) }

// JSON serializes a value for a JSON column in the current transaction.
func JSON(v any) string {
	b, err := json.Marshal(v)
	Must(err)
	return string(b)
}

// Fingerprint returns the lowercase SHA-256 encoding used for board keys
// and creation receipts. Existing rows depend on this exact representation.
func Fingerprint(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}
