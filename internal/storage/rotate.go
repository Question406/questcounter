package storage

import (
	"context"
	"crypto/sha256"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Rotation is opt-in. A shared destination keeps each source path separate.
type Rotation struct {
	Directory string
	Every     time.Duration
	Keep      int
}

const snapshotTime = "20060102T150405.000000000Z"

func (r Rotation) folder(src string) (string, error) {
	abs, err := filepath.Abs(src)
	if err != nil {
		return "", err
	}
	id := sha256.Sum256([]byte(abs))
	return filepath.Join(r.Directory, fmt.Sprintf("questcounter-%x", id[:8])), nil
}

// snapshot prunes only prior regular files in our namespace, after Backup
// has verified and atomically published the new file.
func (r Rotation) snapshot(s Schema, src string, now time.Time) error {
	if r.Keep < 1 || r.Directory == "" {
		return fmt.Errorf("invalid backup configuration")
	}
	dir, err := r.folder(src)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	stamp := now.UTC().Format(snapshotTime)
	if err = s.Backup(src, filepath.Join(dir, stamp+".sqlite")); err != nil {
		return err
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	kept := 1
	for i := len(entries) - 1; i >= 0; i-- {
		e := entries[i]
		t, ok := strings.CutSuffix(e.Name(), ".sqlite")
		if !ok || t >= stamp || !e.Type().IsRegular() {
			continue
		}
		if parsed, err := time.Parse(snapshotTime, t); err != nil || parsed.Format(snapshotTime) != t {
			continue
		}
		if kept < r.Keep {
			kept++
			continue
		}
		if err = os.Remove(filepath.Join(dir, e.Name())); err != nil {
			return err
		}
	}
	return nil
}

// Run serializes snapshots and waits for any in-flight copy before returning.
func (r Rotation) Run(ctx context.Context, s Schema, src string) {
	if r.Every <= 0 {
		return
	}
	tick := time.NewTicker(r.Every)
	defer tick.Stop()
	for ctx.Err() == nil {
		if err := r.snapshot(s, src, time.Now()); err != nil {
			slog.Error("scheduled backup failed", "error", err)
		} else {
			slog.Info("scheduled backup verified")
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}
