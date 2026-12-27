package storage

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
)

// Check verifies the SQLite structure and all foreign keys.
func Check(db *sql.DB) error {
	var result string
	if err := db.QueryRow("PRAGMA integrity_check").Scan(&result); err != nil {
		return err
	}
	if result != "ok" {
		return fmt.Errorf("integrity check: %s", result)
	}
	var count int
	if err := db.QueryRow("SELECT count(*) FROM pragma_foreign_key_check").Scan(&count); err != nil {
		return err
	}
	if count != 0 {
		return fmt.Errorf("%d invalid references", count)
	}
	return nil
}

// Backup uses VACUUM INTO to include committed WAL pages in the snapshot.
// A hard link publishes the copy without replacing an existing file.
func (s Schema) Backup(src, dst string) error {
	db, err := s.Open(src, false)
	if err != nil {
		return err
	}
	defer db.Close()
	tmp, err := os.CreateTemp(filepath.Dir(dst), ".snapshot-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	if err = tmp.Close(); err != nil {
		return err
	}
	if _, err = db.Exec("VACUUM INTO ?", name); err != nil {
		return err
	}
	copied, err := s.Open(name, false)
	if err != nil {
		return err
	}
	err = Check(copied)
	copied.Close()
	if err != nil {
		return err
	}
	f, err := os.OpenFile(name, os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	err = f.Sync()
	f.Close()
	if err != nil {
		return err
	}
	return os.Link(name, dst)
}
