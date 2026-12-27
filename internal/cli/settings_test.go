package cli

import (
	"bytes"
	"flag"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSettingsPrecedence(t *testing.T) {
	file := filepath.Join(t.TempDir(), "config.json")
	must(t, os.WriteFile(file, []byte(`{"data":"file","paused":true,"logFormat":"json","logLevel":"warn"}`), 0600))
	t.Setenv("TRACKER_DATA", "from-env")
	t.Setenv("TRACKER_LOG_LEVEL", "warn")
	t.Setenv("TRACKER_LOG_FORMAT", "")
	t.Setenv("TRACKER_PAUSED", "false")
	cfg, err := readConfig(file)
	must(t, err)
	want(t, cfg.dir, "from-env")
	want(t, cfg.paused, false)
	flags := flag.NewFlagSet("test", flag.ContinueOnError)
	cfg.serviceFlags(flags)
	must(t, flags.Parse([]string{"-log-level", "error"}))
	var buf bytes.Buffer
	log, err := cfg.logger(&buf)
	must(t, err)
	log.Warn("filtered")
	log.Error("example")
	if !strings.Contains(buf.String(), `"msg":"example"`) || strings.Contains(buf.String(), "filtered") {
		t.Fatal(buf.String())
	}
	must(t, os.WriteFile(file, []byte(`{"token":"never-read"}`), 0600))
	if _, err = readConfig(file); err == nil {
		t.Fatal("unknown setting")
	}
}
