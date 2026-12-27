package storage

import (
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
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
	tmp, err := os.CreateTemp(filepath.Dir(dst), ".snapshot-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer func() {
		if err := os.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
			slog.Warn("could not remove temporary snapshot", "error", err)
		}
	}()
	if err = tmp.Close(); err != nil {
		return err
	}
	db, err := s.Open(src, false)
	if err != nil {
		return err
	}
	_, copyErr := db.Exec("VACUUM INTO ?", name)
	if err = errors.Join(copyErr, db.Close()); err != nil {
		return err
	}
	copied, err := s.Open(name, false)
	if err != nil {
		return err
	}
	if err = errors.Join(Check(copied), copied.Close()); err != nil {
		return err
	}
	f, err := os.OpenFile(name, os.O_RDWR, 0600)
	if err != nil {
		return err
	}
	if err = errors.Join(f.Sync(), f.Close()); err != nil {
		return err
	}
	return os.Link(name, dst)
}
