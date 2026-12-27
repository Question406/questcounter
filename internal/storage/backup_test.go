package storage

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBackupRefusesUnknownVersionAndOverwrite(t *testing.T) {
	schema := Schema{Version: 2, Upgrade: func(db *sql.DB, version int) error {
		_, err := db.Exec("CREATE TABLE sample(n INTEGER); INSERT INTO sample VALUES(42); PRAGMA user_version=2")
		return err
	}}
	dir := t.TempDir()
	source, dst := filepath.Join(dir, "live.sqlite"), filepath.Join(dir, "snapshot.sqlite")
	db, err := schema.Open(source, true)
	if err != nil {
		t.Fatal(err)
	}
	defer closeDB(t, db)
	older := Schema{Version: 1}
	if err = older.Backup(source, dst); err == nil {
		t.Fatal("copied an unsupported schema")
	}
	if err = schema.Backup(source, dst); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("DELETE FROM sample"); err != nil {
		t.Fatal(err)
	}
	if err = schema.Backup(source, dst); err == nil {
		t.Fatal("overwrote the original backup")
	}
	copy, err := schema.Open(dst, false)
	if err != nil {
		t.Fatal(err)
	}
	defer closeDB(t, copy)
	var n int
	if err = copy.QueryRow("SELECT n FROM sample").Scan(&n); err != nil || n != 42 {
		t.Fatal(n, err)
	}
}

func TestBackupDoesNotPublishInvalidReferences(t *testing.T) {
	schema := Schema{Version: 1, Upgrade: func(db *sql.DB, _ int) error {
		_, err := db.Exec(`
PRAGMA foreign_keys = OFF;
CREATE TABLE parent(id INTEGER PRIMARY KEY);
CREATE TABLE child(ref INTEGER REFERENCES parent(id));
INSERT INTO child VALUES (42);
PRAGMA user_version = 1;`)
		return err
	}}
	dir := t.TempDir()
	source, dst := filepath.Join(dir, "source.sqlite"), filepath.Join(dir, "snapshot.sqlite")
	db, err := schema.Open(source, true)
	if err != nil {
		t.Fatal(err)
	}
	closeDB(t, db)
	if err := schema.Backup(source, dst); err == nil || !strings.Contains(err.Error(), "invalid references") {
		t.Fatalf("expected a foreign key error, got %v", err)
	}
	if _, err := os.Stat(dst); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("snapshot was not withheld: %v", err)
	}
	if files, err := filepath.Glob(filepath.Join(dir, ".snapshot-*")); err != nil || len(files) > 0 {
		t.Fatalf("temporary snapshots %v: %v", files, err)
	}
}
