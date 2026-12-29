package cli

import (
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/httpapi"
)

func socketConfig(t *testing.T) config {
	t.Helper()
	// Keep the path below the platform's sockaddr_un limit.
	dir, err := os.MkdirTemp("", "qc-")
	must(t, err)
	t.Cleanup(func() { must(t, os.RemoveAll(dir)) })
	return config{addr: "unix", dir: dir}
}

func TestSocketDirectory(t *testing.T) {
	cfg := socketConfig(t)
	must(t, cfg.checkSocketDir())
	link := filepath.Join(t.TempDir(), "link")
	must(t, os.Symlink(cfg.dir, link))
	linked := config{dir: link + "/"}
	if linked.checkSocketDir() == nil {
		t.Fatal("accepted symlink to private directory")
	}
	must(t, os.Chmod(cfg.dir, 0750))
	if cfg.checkSocketDir() == nil {
		t.Fatal("accepted group access")
	}
	t.Setenv("TRACKER_ADDR", "unix")
	t.Setenv("TRACKER_DATA", cfg.dir)
	t.Setenv("TRACKER_URL", "")
	t.Setenv("TRACKER_CONFIG", "")
	if err := Run([]string{"call", "create_project", "{}"}, nil); err == nil || !strings.Contains(err.Error(), "private data directory") {
		t.Fatalf("unexpected directory check: %v", err)
	}
	if _, err := os.Stat(filepath.Join(cfg.dir, "claims")); !os.IsNotExist(err) {
		t.Fatal("accessed claim directory before checking permissions")
	}
}

func TestSocketPath(t *testing.T) {
	cfg := socketConfig(t)
	path := cfg.httpSocket()
	reject := func() {
		t.Helper()
		before, err := os.Lstat(path)
		must(t, err)
		if ln, err := cfg.listenBoard(); err == nil {
			must(t, ln.Close())
			t.Fatal("replaced occupied path")
		}
		after, err := os.Lstat(path)
		must(t, err)
		if !os.SameFile(before, after) {
			t.Fatal("replaced existing entry")
		}
	}
	must(t, os.WriteFile(path, nil, 0600))
	reject()
	must(t, os.Remove(path))
	must(t, os.Symlink("missing", path))
	reject()
	must(t, os.Remove(path))
	old, err := net.ListenUnix("unix", &net.UnixAddr{Name: path, Net: "unix"})
	must(t, err)
	old.SetUnlinkOnClose(false)
	reject()
	must(t, old.Close())
	ln, err := cfg.listenBoard()
	must(t, err)
	info, err := os.Stat(path)
	must(t, err)
	want(t, info.Mode().Perm(), os.FileMode(0600))
	must(t, ln.Close())
	if _, err := os.Lstat(path); !os.IsNotExist(err) {
		t.Fatal("socket survived close")
	}
}

func TestSocketTransport(t *testing.T) {
	for _, token := range []string{"", strings.Repeat("t", 24)} {
		cfg := socketConfig(t)
		cfg.token = token
		ln, err := cfg.listenBoard()
		must(t, err)
		srv := &http.Server{Handler: httpapi.Protect(token, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			httpapi.Respond(w, 200, map[string]string{"name": "QuestCounter", "version": "test"})
		}))}
		go func() { _ = srv.Serve(ln) }()
		t.Cleanup(func() { must(t, srv.Close()) })
		must(t, cfg.doctor())
		must(t, cfg.client([]string{"status"}))
		probe := func(method, host, origin string, wantCode int) {
			t.Helper()
			req, err := http.NewRequest(method, cfg.baseURL()+"/api/health", nil)
			must(t, err)
			req.Host = host
			req.Header.Set("Origin", origin)
			resp, err := cfg.boardClient(time.Second * 3).Do(req)
			must(t, err)
			must(t, resp.Body.Close())
			want(t, resp.StatusCode, wantCode)
		}
		if token == "" {
			probe("GET", "127.0.0.1:8080", "http://127.0.0.1:8080", 200)
			probe("GET", "example.com:8080", "", 403)
			probe("GET", "localhost", "https://example.com", 403)
			probe("POST", "localhost", "", 403)
			must(t, cfg.client([]string{"call", "create_project", "{}"}))
		} else {
			probe("GET", "localhost", "", 401)
		}
	}
}

func TestSocketURLOverride(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		httpapi.Respond(w, 200, map[string]string{"name": "QuestCounter", "version": "test"})
	}))
	defer srv.Close()
	cfg := config{addr: "unix", dir: t.TempDir(), url: srv.URL + "/"}
	want(t, cfg.baseURL(), srv.URL)
	must(t, cfg.doctor())
	must(t, cfg.client([]string{"status"}))
}

func TestBoardListenerTokenPolicy(t *testing.T) {
	for _, addr := range []string{"unix", "127.0.0.1:0", "0.0.0.0:0"} {
		cfg := socketConfig(t)
		cfg.addr = addr
		if addr != "0.0.0.0:0" {
			cfg.token = "short"
		}
		if ln, err := cfg.listenBoard(); err == nil {
			must(t, ln.Close())
			t.Fatal("invalid token accepted")
		}
	}
	cfg := config{addr: "127.0.0.1:0"}
	ln, err := cfg.listenBoard()
	must(t, err)
	want(t, ln.Addr().Network(), "tcp")
	must(t, ln.Close())
}
