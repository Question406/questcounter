package cli

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/Question406/questcounter/internal/httpapi"
	"github.com/Question406/questcounter/internal/observe"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/tracker"
)

func (cfg config) serve(db *sql.DB, assignee, sharedOwner string) error {
	host, _, err := net.SplitHostPort(cfg.addr)
	if err != nil {
		return err
	}
	if (!httpapi.Loopback(host) || cfg.token != "") && len(cfg.token) < 24 {
		return errors.New("set TRACKER_TOKEN (at least 24 characters)")
	}
	ln, err := net.Listen("tcp", cfg.addr)
	if err != nil {
		return err
	}
	defer ln.Close()
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	control := filepath.Join(cfg.dir, "control.sock")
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
	monitor := new(observe.Monitor)
	stopAdmin, err := cfg.startAdmin(monitor, db)
	if err != nil {
		return err
	}
	defer stopAdmin()
	events := new(httpapi.Events)
	s := tracker.New(db, tracker.Policy{LocalHooks: cfg.local, Paused: cfg.paused, DefaultAssignee: assignee, SharedDetailsOwner: sharedOwner})
	srv := http.Server{Handler: monitor.Wrap(httpapi.NewHandler(s, cfg.token, events, cfg.site)), ReadHeaderTimeout: 5 * time.Second, BaseContext: func(net.Listener) context.Context { return ctx }}
	pidFile := filepath.Join(cfg.dir, "server.pid")
	if err = os.WriteFile(pidFile, []byte(strconv.Itoa(os.Getpid())), 0600); err != nil {
		return err
	}
	defer os.Remove(pidFile)
	rotation, err := cfg.rotation()
	if err != nil {
		return err
	}
	backedUp := make(chan struct{})
	go func() {
		defer close(backedUp)
		if !cfg.paused {
			rotation.Run(ctx, schema.Board, cfg.databasePath())
		}
	}()
	ended := make(chan struct{})
	go func() {
		defer close(ended)
		if !cfg.paused {
			s.RunScheduler(ctx, events.Notify)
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
	slog.Info("board listening", "version", tracker.Release, "address", ln.Addr().String(), "paused", cfg.paused)
	err = srv.Serve(ln)
	cancel()
	<-shutdown
	<-ended
	<-backedUp
	if errors.Is(err, http.ErrServerClosed) {
		return nil
	}
	return err
}
