package storage

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestVerifiedRotation(t *testing.T) {
	src := filepath.Join(t.TempDir(), "live.sqlite")
	s := Schema{Version: 1, Upgrade: func(db *sql.DB, _ int) error {
		_, err := db.Exec("CREATE TABLE test(n INTEGER); PRAGMA user_version=1")
		return err
	}}
	db, err := s.Open(src, true)
	if err != nil {
		t.Fatal(err)
	}
	defer closeDB(t, db)
	r := Rotation{Directory: t.TempDir(), Keep: 2}
	now := time.Now()
	save := func(i int) {
		t.Helper()
		if err := r.snapshot(s, src, now.Add(time.Duration(i)*time.Hour)); err != nil {
			t.Fatal(err)
		}
	}
	save(0)
	dir, _ := r.folder(src)
	manual := filepath.Join(dir, "manual.sqlite")
	if err = os.WriteFile(manual, []byte("user"), 0600); err != nil {
		t.Fatal(err)
	}
	save(1)
	save(2)
	first := filepath.Join(dir, now.UTC().Format(snapshotTime)+".sqlite")
	if _, err = os.Stat(first); !os.IsNotExist(err) {
		t.Fatal("old snapshot remains")
	}
	if err = r.snapshot(Schema{}, src, now.Add(4*time.Hour)); err == nil {
		t.Fatal("unknown schema")
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 3 {
		t.Fatalf("rotation lost a snapshot: %v %v", files, err)
	}
	if b, err := os.ReadFile(manual); err != nil || string(b) != "user" {
		t.Fatal("manual backup changed")
	}
}
