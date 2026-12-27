package storage

import (
	"database/sql"
	"path/filepath"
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
