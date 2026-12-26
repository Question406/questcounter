package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"crypto/sha256"
	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/licenses"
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

var addr string
var dir = env("TRACKER_DATA", dataHome(os.Getenv("HOME")))
var token = os.Getenv("TRACKER_TOKEN")

func base() string { return strings.TrimRight(env("TRACKER_URL", "http://"+addr), "/") }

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
		return tracker.Backup(dbpath, flags.Arg(0))
	case "restore":
		for _, ext := range []string{"", "-shm", "-wal", "-journal"} {
			if _, err := os.Lstat(dbpath + ext); !os.IsNotExist(err) {
				return errors.New("restore requires a fresh data directory")
			}
		}
		return tracker.Backup(flags.Arg(0), dbpath)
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
	db, err := tracker.Open(dbpath, cmd != "check")
	if err != nil {
		return err
	}
	defer db.Close()
	if cmd == "check" {
		if err = tracker.Check(db); err == nil {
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
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return err
	}
	if (!tracker.Loopback(host) || token != "") && len(token) < 24 {
		return errors.New("set TRACKER_TOKEN (at least 24 characters)")
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	defer ln.Close()
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	control := filepath.Join(dir, "control.sock")
	if f, e := os.Lstat(control); e == nil && f.Mode()&os.ModeSocket != 0 {
		os.Remove(control)
	}
	sock, err := net.Listen("unix", control)
	if err != nil {
		return err
	}
	defer sock.Close()
	done := make(chan struct{})
	defer close(done)
	go func() {
		for {
			conn, e := sock.Accept()
			if e != nil {
				return
			}
			conn.SetReadDeadline(time.Now().Add(time.Second))
			buf := make([]byte, 5)
			if _, e = io.ReadFull(conn, buf); e == nil && string(buf) == "stop\n" {
				cancel()
				<-done
				conn.Close()
				return
			}
			conn.Close()
		}
	}()
	s := tracker.NewServer(db, tracker.Config{Token: token, LocalHooks: *local, Paused: *paused, DefaultAssignee: assignee, SharedDetailsOwner: sharedOwner})
	srv := http.Server{Handler: s.Handler(), ReadHeaderTimeout: 5 * time.Second, BaseContext: func(net.Listener) context.Context { return ctx }}
	pidFile := filepath.Join(dir, "server.pid")
	if err = os.WriteFile(pidFile, []byte(strconv.Itoa(os.Getpid())), 0600); err != nil {
		return err
	}
	defer os.Remove(pidFile)
	ended := make(chan struct{})
	go func() {
		defer close(ended)
		if !*paused {
			s.RunScheduler(ctx)
		}
	}()
	shutdown := make(chan struct{})
	go func() {
		<-ctx.Done()
		timeout, stop := context.WithTimeout(context.Background(), 8*time.Second)
		defer stop()
		srv.Shutdown(timeout)
		close(shutdown)
	}()
	log.Printf("%s %s · %s, reminders paused=%v", tracker.Product, tracker.Release, ln.Addr(), *paused)
	err = srv.Serve(ln)
	cancel()
	<-shutdown
	<-ended
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}
func printJSON(v any) error {
	e := json.NewEncoder(os.Stdout)
	e.SetIndent("", "  ")
	return e.Encode(v)
}
func client(a []string) error {
	u, err := url.Parse(base())
	if err != nil || u.User != nil || u.Scheme != "https" && !(u.Scheme == "http" && tracker.Loopback(u.Hostname())) {
		return errors.New("use HTTPS or loopback")
	}
	path := "/api/health"
	method := "GET"
	var body []byte
	var op string
	claims := filepath.Join(dir, "claims", fmt.Sprintf("%x", sha256.Sum256([]byte(base())))[:16])
	switch a[0] {
	case "overview":
		path = "/api/projects"
	case "get":
		if len(a) != 2 || !strings.HasPrefix(a[1], "/api/") {
			return errors.New("board get /api/...")
		}
		path = a[1]
	case "call":
		if len(a) < 2 || tracker.Tools()[a[1]] == "" {
			return errors.New("see board tools")
		}
		op = a[1]
		method = "POST"
		path = "/api/call/" + op
		if len(a) > 2 && a[2] != "-" {
			body = []byte(a[2])
		} else {
			body, err = io.ReadAll(os.Stdin)
			if err != nil {
				return err
			}
		}
		var params map[string]json.RawMessage
		if err = json.Unmarshal(body, &params); err != nil || params == nil {
			return errors.New("expected JSON object")
		}
		var id int64
		if json.Unmarshal(params["taskId"], &id) == nil && id > 0 && params["claimToken"] == nil {
			if raw, e := os.ReadFile(filepath.Join(claims, strconv.FormatInt(id, 10))); e == nil {
				params["claimToken"], _ = json.Marshal(string(raw))
			}
		}
		if err = os.MkdirAll(claims, 0700); err != nil {
			return err
		}
		body, _ = json.Marshal(params)
	}
	req, err := http.NewRequest(method, base()+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("X-Tracker", "1")
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	c := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	if resp.StatusCode != 200 {
		return fmt.Errorf("%s %s", resp.Status, data)
	}
	if a[0] == "overview" {
		var list []struct {
			ID, Total         int
			Name, Description string
			Counts            map[string]int
			Latest            *struct{ Title, Content string }
		}
		if err = json.Unmarshal(data, &list); err != nil {
			return err
		}
		messages, err := overviewMessages()
		if err != nil {
			return err
		}
		fmt.Println("# QuestCounter " + messages.Overview)
		for _, p := range list {
			fmt.Printf("\n## [%s](%s/?project=%d)\n%s\n", p.Name, base(), p.ID, p.Description)
			if p.Latest != nil {
				fmt.Printf("\n%s\n\n%s\n", p.Latest.Title, p.Latest.Content)
			}
			fmt.Printf("\n%s\n", messages.counts(p.Counts["DONE"], p.Total, p.Counts["BLOCKED"]))
		}
		return nil
	}
	if op != "" {
		var out map[string]json.RawMessage
		if err = json.Unmarshal(data, &out); err != nil {
			return err
		}
		var id int64
		var claim, status string
		if json.Unmarshal(out["taskId"], &id) == nil {
			file := filepath.Join(claims, strconv.FormatInt(id, 10))
			if json.Unmarshal(out["claimToken"], &claim) == nil {
				if err = os.WriteFile(file, []byte(claim), 0600); err != nil {
					return err
				}
				delete(out, "claimToken")
			}
			if json.Unmarshal(out["status"], &status) == nil && (status == "DONE" || status == "TODO") {
				os.Remove(file)
			}
		}
		return printJSON(out)
	}
	var out json.RawMessage
	if err = json.Unmarshal(data, &out); err != nil {
		return err
	}
	return printJSON(out)
}
