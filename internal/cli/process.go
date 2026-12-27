package cli

import (
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"time"
)

func (cfg config) start(args []string) error {
	binary, err := os.Executable()
	if err != nil {
		return err
	}
	logs, err := os.OpenFile(filepath.Join(cfg.dir, "board.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer closeResource("board log", logs)
	prefix := []string{"serve"}
	if cfg.configPath != "" {
		prefix = []string{"--config", cfg.configPath, "serve"}
	}
	c := exec.Command(binary, append(prefix, args...)...)
	c.Stdout = logs
	c.Stderr = logs
	c.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	if err = c.Start(); err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- c.Wait() }()
	for range 60 {
		select {
		case err = <-done:
			return fmt.Errorf("start: %v; see board.log", err)
		case <-time.After(100 * time.Millisecond):
		}
		if pid, _ := os.ReadFile(filepath.Join(cfg.dir, "server.pid")); string(pid) == strconv.Itoa(c.Process.Pid) {
			fmt.Println(cfg.addr)
			return nil
		}
	}
	return errors.New("start timeout; see board.log")
}

func (cfg config) stop() error {
	sock, err := net.DialTimeout("unix", filepath.Join(cfg.dir, "control.sock"), time.Second)
	if err != nil {
		return err
	}
	defer closeResource("control connection", sock)
	if err := sock.SetDeadline(time.Now().Add(12 * time.Second)); err != nil {
		return err
	}
	_, err = sock.Write([]byte("stop\n"))
	if err != nil {
		return err
	}
	_, err = io.Copy(io.Discard, sock)
	return err
}
