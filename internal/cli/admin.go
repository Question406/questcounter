package cli

import (
	"database/sql"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"time"

	"github.com/Question406/questcounter/internal/observe"
)

func (c config) validateAdmin() error {
	if c.adminAddr == "" {
		if c.profiles {
			return errors.New("pprof requires an admin address")
		}
		return nil
	}
	addr, err := netip.ParseAddrPort(c.adminAddr)
	if err != nil || !addr.Addr().IsLoopback() {
		return errors.New("admin address must use a loopback IP and port")
	}
	if len(c.adminToken) < 24 || c.adminToken == c.token {
		return errors.New("set a separate TRACKER_ADMIN_TOKEN of at least 24 characters")
	}
	return nil
}

func (c config) startAdmin(m *observe.Monitor, db *sql.DB) (func(), error) {
	if err := c.validateAdmin(); err != nil {
		return nil, err
	}
	if c.adminAddr == "" {
		return func() {}, nil
	}
	ln, err := net.Listen("tcp", c.adminAddr)
	if err != nil {
		return nil, err
	}
	srv := http.Server{Handler: m.Admin(db, c.adminToken, c.profiles), ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 30 * time.Second}
	go func() {
		if e := srv.Serve(ln); e != nil && !errors.Is(e, http.ErrServerClosed) {
			slog.Error("admin listener stopped", "error", e)
		}
	}()
	return func() { closeResource("admin server", &srv) }, nil
}
