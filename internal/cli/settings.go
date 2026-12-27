package cli

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strconv"
)

// Credentials and outbound host permissions stay outside the JSON file.
type settings struct {
	BackupDir       string `json:"backupDir"`
	BackupEvery     string `json:"backupEvery"`
	BackupKeep      int    `json:"backupKeep"`
	AdminAddress    string `json:"adminAddress"`
	Profiles        bool   `json:"pprof"`
	Data            string `json:"data"`
	Address         string `json:"address"`
	URL             string `json:"url"`
	DefaultAssignee string `json:"defaultAssignee"`
	SharedOwner     string `json:"sharedDetailsOwner"`
	LogLevel        string `json:"logLevel"`
	LogFormat       string `json:"logFormat"`
	Paused          bool   `json:"paused"`
}

func readConfig(path string) (config, error) {
	s := settings{BackupEvery: "0", BackupKeep: 7, Data: dataHome(os.Getenv("HOME")), LogFormat: "text", LogLevel: "info"}
	if path != "" {
		f, err := os.Open(path)
		if err != nil {
			return config{}, err
		}
		defer closeResource("settings", f)
		dec := json.NewDecoder(f)
		dec.DisallowUnknownFields()
		if err := dec.Decode(&s); err != nil {
			return config{}, fmt.Errorf("read settings: %w", err)
		}
		if dec.Decode(new(any)) != io.EOF {
			return config{}, errors.New("expected one settings object")
		}
	}
	c := config{
		backupDir:   env("TRACKER_BACKUP_DIR", s.BackupDir),
		backupEvery: env("TRACKER_BACKUP_EVERY", s.BackupEvery),
		backupKeep:  s.BackupKeep,
		adminAddr:   env("TRACKER_ADMIN_ADDR", s.AdminAddress),
		adminToken:  os.Getenv("TRACKER_ADMIN_TOKEN"),
		profiles:    s.Profiles,
		configPath:  path,
		dir:         env("TRACKER_DATA", s.Data),
		addr:        env("TRACKER_ADDR", s.Address),
		url:         env("TRACKER_URL", s.URL),
		token:       os.Getenv("TRACKER_TOKEN"),
		paused:      s.Paused,
		assignee:    env("TRACKER_DEFAULT_ASSIGNEE", s.DefaultAssignee),
		sharedOwner: env("TRACKER_SHARED_DETAILS_OWNER", s.SharedOwner),
		logLevel:    env("TRACKER_LOG_LEVEL", s.LogLevel),
		logFormat:   env("TRACKER_LOG_FORMAT", s.LogFormat),
	}
	if v := os.Getenv("TRACKER_BACKUP_KEEP"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			return config{}, fmt.Errorf("TRACKER_BACKUP_KEEP: %w", err)
		}
		c.backupKeep = n
	}
	if c.dir == "" {
		return config{}, errors.New("empty data path")
	}
	if raw := os.Getenv("TRACKER_PPROF"); raw != "" {
		v, err := strconv.ParseBool(raw)
		if err != nil {
			return config{}, fmt.Errorf("TRACKER_PPROF: %w", err)
		}
		c.profiles = v
	}
	if raw := os.Getenv("TRACKER_PAUSED"); raw != "" {
		v, err := strconv.ParseBool(raw)
		if err != nil {
			return config{}, fmt.Errorf("TRACKER_PAUSED: %w", err)
		}
		c.paused = v
	}
	return c, nil
}

func (cfg *config) serviceFlags(flags *flag.FlagSet) {
	flags.StringVar(&cfg.backupEvery, "backup-every", cfg.backupEvery, "verified backup frequency, such as 24h (0 disables)")
	flags.IntVar(&cfg.backupKeep, "backup-keep", cfg.backupKeep, "scheduled copies per board")
	flags.StringVar(&cfg.backupDir, "backup-dir", cfg.backupDir, "backup destination root")
	flags.StringVar(&cfg.adminAddr, "admin-addr", cfg.adminAddr, "loopback address for authenticated metrics")
	flags.BoolVar(&cfg.profiles, "pprof", cfg.profiles, "enable profiling on the admin listener")
	flags.BoolVar(&cfg.paused, "paused", cfg.paused, "pause reminders")
	flags.BoolVar(&cfg.local, "local-hooks", false, "allow test hooks over HTTP on loopback")
	flags.StringVar(&cfg.logLevel, "log-level", cfg.logLevel, "debug, info, warn or error")
	flags.StringVar(&cfg.logFormat, "log-format", cfg.logFormat, "text or json")
	flags.StringVar(&cfg.assignee, "default-assignee", cfg.assignee, "default task owner")
	flags.StringVar(&cfg.sharedOwner, "shared-details-owner", cfg.sharedOwner, "owner for shared detail edits")
}

func (cfg config) logger(w io.Writer) (*slog.Logger, error) {
	var level slog.Level
	if err := level.UnmarshalText([]byte(cfg.logLevel)); err != nil {
		return nil, err
	}
	opts := &slog.HandlerOptions{Level: level}
	switch cfg.logFormat {
	case "text":
		return slog.New(slog.NewTextHandler(w, opts)), nil
	case "json":
		return slog.New(slog.NewJSONHandler(w, opts)), nil
	}
	return nil, errors.New("log format must be text or json")
}
