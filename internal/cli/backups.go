package cli

import (
	"errors"
	"path/filepath"
	"time"

	"github.com/Question406/questcounter/internal/storage"
)

func (cfg config) rotation() (storage.Rotation, error) {
	interval, err := time.ParseDuration(cfg.backupEvery)
	if err != nil || (interval != 0 && interval < time.Minute) || cfg.backupKeep < 1 {
		return storage.Rotation{}, errors.New("use a backup interval of 0 or at least 1m and keep at least one copy")
	}
	dir := cfg.backupDir
	if dir == "" {
		dir = filepath.Join(cfg.dir, "backups")
	}
	return storage.Rotation{Directory: dir, Every: interval, Keep: cfg.backupKeep}, nil
}
