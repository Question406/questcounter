package cli

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/storage"
)

func (cfg config) databasePath() string {
	return filepath.Join(cfg.dir, "tracker.sqlite")
}

func (cfg config) database(cmd, file string) error {
	assignee := strings.TrimSpace(cfg.assignee)
	sharedOwner := strings.TrimSpace(cfg.sharedOwner)
	if cmd == "serve" {
		for key, name := range map[string]string{"TRACKER_DEFAULT_ASSIGNEE": assignee, "TRACKER_SHARED_DETAILS_OWNER": sharedOwner} {
			if len([]rune(name)) > 60 || strings.ContainsAny(name, "\r\n") {
				return fmt.Errorf("%s must be a single line of up to 60 characters", key)
			}
		}
	}
	if cmd == "serve" || cmd == "import" {
		lock, err := os.OpenFile(filepath.Join(cfg.dir, "server.lock"), os.O_CREATE|os.O_RDWR, 0600)
		if err != nil {
			return err
		}
		defer closeResource("board lock", lock)
		if syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
			return errors.New("data directory in use")
		}
	}
	db, err := schema.Board.Open(cfg.databasePath(), cmd != "check")
	if err != nil {
		return err
	}
	defer closeResource("board database", db)
	if cmd == "check" {
		if err = storage.Check(db); err == nil {
			fmt.Println("integrity + foreign keys OK")
		}
		return err
	}
	if cmd == "import" {
		f, err := os.Open(file)
		if err != nil {
			return err
		}
		defer closeResource("import file", f)
		result, err := schema.Import(db, f)
		if err != nil {
			return err
		}
		return printJSON(result)
	}
	return cfg.serve(db, assignee, sharedOwner)
}
