package cli

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// A rename must not silently open an empty database after upgrading.
func dataHome(home string) string {
	current := filepath.Join(home, ".questcounter")
	legacy := filepath.Join(home, ".projtracker")
	if _, err := os.Stat(filepath.Join(current, "tracker.sqlite")); os.IsNotExist(err) {
		if _, oldErr := os.Stat(filepath.Join(legacy, "tracker.sqlite")); oldErr == nil {
			return legacy
		}
	}
	return current
}

// A local profile can reserve a different loopback port for both serve and CLI.
func localAddress(data string) (string, error) {
	if value := os.Getenv("TRACKER_ADDR"); value != "" {
		return value, nil
	}
	raw, err := os.ReadFile(filepath.Join(data, "port"))
	if os.IsNotExist(err) {
		return "127.0.0.1:18728", nil
	}
	if err != nil {
		return "", err
	}
	port, err := strconv.ParseUint(strings.TrimSpace(string(raw)), 10, 16)
	if err != nil || port == 0 {
		return "", errors.New("invalid local port in data directory")
	}
	return fmt.Sprintf("127.0.0.1:%d", port), nil
}

// Each invocation owns its flags, data directory and credentials.
type config struct {
	backupEvery, backupDir                                 string
	backupKeep                                             int
	site                                                   fs.FS
	adminAddr, adminToken                                  string
	profiles                                               bool
	dir, addr                                              string
	url, token                                             string
	local, paused                                          bool
	configPath, assignee, sharedOwner, logLevel, logFormat string
}

func (cfg config) baseURL() string {
	if cfg.url != "" {
		return strings.TrimRight(cfg.url, "/")
	}
	return "http://" + cfg.addr
}
