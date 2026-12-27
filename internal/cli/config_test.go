package cli

import (
	"os"
	"path/filepath"
	"testing"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}

func TestBrandUpgradeKeepsExistingDataAndPort(t *testing.T) {
	home := t.TempDir()
	old := filepath.Join(home, ".projtracker")
	current := filepath.Join(home, ".questcounter")
	want(t, dataHome(home), current)
	must(t, os.Mkdir(old, 0700))
	must(t, os.WriteFile(filepath.Join(old, "tracker.sqlite"), nil, 0600))
	want(t, dataHome(home), old)
	t.Setenv("TRACKER_ADDR", "")
	addr, err := localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:18728")
	must(t, os.WriteFile(filepath.Join(old, "port"), []byte("18729\n"), 0600))
	addr, err = localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:18729")
	must(t, os.WriteFile(filepath.Join(old, "port"), []byte("0.0.0.0:90"), 0600))
	if _, err = localAddress(old); err == nil {
		t.Error("unexpected host from port file")
	}
	t.Setenv("TRACKER_ADDR", "127.0.0.1:9876")
	addr, err = localAddress(old)
	must(t, err)
	want(t, addr, "127.0.0.1:9876")
	must(t, os.Mkdir(current, 0700))
	must(t, os.WriteFile(filepath.Join(current, "tracker.sqlite"), nil, 0600))
	want(t, dataHome(home), current)
}

func TestConfigIsPerInvocation(t *testing.T) {
	t.Setenv("TRACKER_DATA", t.TempDir())
	t.Setenv("TRACKER_URL", "https://first.example/")
	t.Setenv("TRACKER_TOKEN", "first")
	t.Setenv("TRACKER_ADDR", "")
	first, err := readConfig("")
	must(t, err)
	t.Setenv("TRACKER_URL", "")
	t.Setenv("TRACKER_TOKEN", "second")
	second, err := readConfig("")
	must(t, err)
	second.addr = "127.0.0.1:1234"
	want(t, first.baseURL(), "https://first.example")
	want(t, first.token, "first")
	want(t, second.baseURL(), "http://127.0.0.1:1234")
	want(t, second.token, "second")
	if newClaims(first.dir, first.baseURL()) == newClaims(second.dir, second.baseURL()) {
		t.Fatal("two endpoints share a claim directory")
	}
}
