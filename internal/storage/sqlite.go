// Package storage opens versioned SQLite files and copies consistent backups.
package storage

import (
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"path/filepath"

	_ "modernc.org/sqlite"
)

// Schema binds a database version to the code that upgrades older files.
type Schema struct {
	Version int
	Upgrade func(db *sql.DB, current int) error
}

// Open serializes snapshots and commands on one connection. With init enabled,
// it also creates missing files and upgrades earlier versions.
func (s Schema) Open(path string, init bool) (*sql.DB, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	mode := "rw"
	if init {
		mode = "rwc"
	}
	u := url.URL{Scheme: "file", Path: path}
	db, err := sql.Open("sqlite", u.String()+"?mode="+mode+"&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)&_pragma=synchronous(FULL)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	var v int
	err = db.QueryRow("PRAGMA user_version").Scan(&v)
	fresh := init && v == 0
	if err == nil && !fresh && (v < 1 || v > s.Version) {
		err = fmt.Errorf("unknown schema version %d", v)
	}
	if err == nil && init {
		_, err = db.Exec("PRAGMA journal_mode=WAL")
		if err == nil {
			err = s.Upgrade(db, v)
		}
	}
	if err != nil {
		return nil, errors.Join(err, db.Close())
	}
	return db, nil
}
