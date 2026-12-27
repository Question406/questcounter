package cli

import (
	"errors"
	"os"
	"testing"

	"github.com/Question406/questcounter/internal/schema"
)

func TestOfflineCheckRequiresAnExistingBoard(t *testing.T) {
	cfg := config{dir: t.TempDir()}
	if err := cfg.database("check", ""); err == nil {
		t.Fatal("checked a missing board")
	}
	if _, err := os.Stat(cfg.databasePath()); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("unexpected database state after check: %v", err)
	}
	db, err := schema.Board.Open(cfg.databasePath(), true)
	must(t, err)
	must(t, db.Close())
	must(t, cfg.database("check", ""))
}
