// Package cli handles process configuration, lifecycle and remote commands.
package cli

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/licenses"
)

// Run executes a board command using the current process environment.
func Run(a []string) error {
	if len(a) == 0 {
		a = []string{"serve"}
	}
	cmd := a[0]
	flags := flag.NewFlagSet(cmd, flag.ContinueOnError)
	flags.StringVar(&addr, "addr", addr, "IP:port")
	flags.StringVar(&dir, "data", dir, "persistent directory")
	paused := flags.Bool("paused", false, "pause scheduler")
	local := flags.Bool("local-hooks", false, "allow test hooks over HTTP on loopback")
	switch cmd {
	case "licenses":
		files, err := licenses.Files.ReadDir(".")
		if err != nil {
			return err
		}
		for _, file := range files {
			b, err := licenses.Files.ReadFile(file.Name())
			if err != nil {
				return err
			}
			fmt.Printf("%s\n\n%s\n", file.Name(), b)
		}
		return nil
	case "tools":
		if len(a) == 1 {
			return printJSON(tracker.Tools())
		}
		if spec, ok := tracker.Tools()[a[1]]; ok {
			fmt.Println(spec)
			return nil
		}
		return errors.New("unknown tool")
	case "get", "overview", "call", "status":
		if os.Getenv("TRACKER_URL") == "" {
			var err error
			addr, err = localAddress(dir)
			if err != nil {
				return err
			}
		}
		return client(a)
	case "start", "serve", "stop", "backup", "restore", "import", "check":
	default:
		return errors.New("board serve|start|stop|status|overview|get|tools|call|backup|restore|import|check|licenses")
	}
	if err := flags.Parse(a[1:]); err != nil {
		return err
	}
	if addr == "" && (cmd == "serve" || cmd == "start") {
		var err error
		addr, err = localAddress(dir)
		if err != nil {
			return err
		}
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	dbpath := filepath.Join(dir, "tracker.sqlite")
	if (cmd == "backup" || cmd == "restore" || cmd == "import") && flags.NArg() != 1 {
		return errors.New("supply one file after flags")
	}
	switch cmd {
	case "backup":
		return tracker.Database.Backup(dbpath, flags.Arg(0))
	case "restore":
		for _, ext := range []string{"", "-shm", "-wal", "-journal"} {
			if _, err := os.Lstat(dbpath + ext); !os.IsNotExist(err) {
				return errors.New("restore requires a fresh data directory")
			}
		}
		return tracker.Database.Backup(flags.Arg(0), dbpath)
	case "start":
		binary, err := os.Executable()
		if err != nil {
			return err
		}
		logs, err := os.OpenFile(filepath.Join(dir, "board.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
		if err != nil {
			return err
		}
		defer logs.Close()
		c := exec.Command(binary, append([]string{"serve"}, a[1:]...)...)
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
			if pid, _ := os.ReadFile(filepath.Join(dir, "server.pid")); string(pid) == strconv.Itoa(c.Process.Pid) {
				fmt.Println(addr)
				return nil
			}
		}
		return errors.New("start timeout; see board.log")
	case "stop":
		sock, err := net.DialTimeout("unix", filepath.Join(dir, "control.sock"), time.Second)
		if err != nil {
			return err
		}
		defer sock.Close()
		sock.SetDeadline(time.Now().Add(12 * time.Second))
		_, err = sock.Write([]byte("stop\n"))
		if err != nil {
			return err
		}
		_, err = io.Copy(io.Discard, sock)
		return err
	}
	assignee := strings.TrimSpace(os.Getenv("TRACKER_DEFAULT_ASSIGNEE"))
	sharedOwner := strings.TrimSpace(os.Getenv("TRACKER_SHARED_DETAILS_OWNER"))
	if cmd == "serve" {
		for key, name := range map[string]string{"TRACKER_DEFAULT_ASSIGNEE": assignee, "TRACKER_SHARED_DETAILS_OWNER": sharedOwner} {
			if len([]rune(name)) > 60 || strings.ContainsAny(name, "\r\n") {
				return fmt.Errorf("%s must be a single line of up to 60 characters", key)
			}
		}
	}
	if cmd == "serve" || cmd == "import" {
		lock, err := os.OpenFile(filepath.Join(dir, "server.lock"), os.O_CREATE|os.O_RDWR, 0600)
		if err != nil {
			return err
		}
		defer lock.Close()
		if syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
			return errors.New("data directory in use")
		}
	}
	db, err := tracker.Database.Open(dbpath, cmd != "check")
	if err != nil {
		return err
	}
	defer db.Close()
	if cmd == "check" {
		if err = storage.Check(db); err == nil {
			fmt.Println("integrity + foreign keys OK")
		}
		return err
	}
	if cmd == "import" {
		f, err := os.Open(flags.Arg(0))
		if err != nil {
			return err
		}
		defer f.Close()
		result, err := tracker.Import(db, f)
		if err != nil {
			return err
		}
		return printJSON(result)
	}
	return serve(db, *local, *paused, assignee, sharedOwner)
}
