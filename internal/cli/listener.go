package cli

import (
	"errors"
	"net"
	"os"
	"path/filepath"
	"syscall"
	"time"

	"github.com/Question406/questcounter/internal/httpapi"
)

const addressHelp = "IP:port or unix (http.sock in the private data directory)"

func (cfg config) httpSocket() string { return filepath.Join(cfg.dir, "http.sock") }

// Check the directory before opening a database or accessing client credentials.
func (cfg config) checkSocketDir() error {
	info, err := os.Lstat(filepath.Clean(cfg.dir))
	if err != nil {
		return err
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !info.IsDir() || info.Mode().Perm()&0077 != 0 || !ok || int(stat.Uid) != os.Geteuid() {
		return errors.New("unix requires a private data directory owned by the current user (0700)")
	}
	return nil
}

// The caller holds server.lock. Only reclaim abandoned stream sockets.
func clearStaleSocket(path string) error {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if info.Mode()&os.ModeSocket == 0 {
		return errors.New("http.sock already exists and is not a socket")
	}
	conn, err := net.DialTimeout("unix", path, time.Second)
	if err == nil {
		closeResource("socket probe", conn)
		return errors.New("http.sock is in use")
	}
	if !errors.Is(err, syscall.ECONNREFUSED) {
		return err
	}
	current, err := os.Lstat(path)
	if err != nil || !os.SameFile(info, current) {
		return errors.New("http.sock changed during startup")
	}
	return os.Remove(path)
}

func (cfg config) listenBoard() (net.Listener, error) {
	local := true
	if cfg.addr != "unix" {
		host, _, err := net.SplitHostPort(cfg.addr)
		if err != nil {
			return nil, err
		}
		local = httpapi.Loopback(host)
	}
	if (!local || cfg.token != "") && len(cfg.token) < 24 {
		return nil, errors.New("set TRACKER_TOKEN (at least 24 characters)")
	}
	if cfg.addr != "unix" {
		return net.Listen("tcp", cfg.addr)
	}
	path := cfg.httpSocket()
	if err := clearStaleSocket(path); err != nil {
		return nil, err
	}
	ln, err := net.Listen("unix", path)
	if err != nil {
		return nil, err
	}
	if err := os.Chmod(path, 0600); err != nil {
		closeResource("board socket", ln)
		return nil, err
	}
	return ln, nil
}
