package cli

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"runtime"
	"time"

	"github.com/Question406/questcounter/internal/tracker"
)

// Release builds supply the source commit and its timestamp for reproducibility.
var (
	Revision   = "unknown"
	SourceTime = "unknown"
)

func version() error {
	return printJSON(map[string]string{
		"name":       tracker.Product,
		"version":    tracker.Release,
		"commit":     Revision,
		"sourceTime": SourceTime,
		"go":         runtime.Version(),
		"platform":   runtime.GOOS + "/" + runtime.GOARCH,
	})
}

// Do not print URLs, tokens, response bodies or claim paths in a diagnostic.
func (cfg config) doctor() error {
	fmt.Printf("Local %s %s (%s/%s)\n", tracker.Product, tracker.Release, runtime.GOOS, runtime.GOARCH)
	if err := validateBase(cfg.baseURL()); err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodGet, cfg.baseURL()+"/api/health/ready", nil)
	if err != nil {
		return errors.New("invalid board URL")
	}
	if cfg.token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.token)
	}
	c := http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := c.Do(req)
	if err != nil {
		return errors.New("board unreachable. Check the address, tunnel and service")
	}
	defer closeResource("readiness response", resp.Body)
	if resp.StatusCode == 401 {
		return errors.New("authentication failed. Check TRACKER_TOKEN")
	}
	if resp.StatusCode != 200 {
		return fmt.Errorf("readiness failed (HTTP %d)", resp.StatusCode)
	}
	var h struct {
		Name, Version string
		Paused        bool
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 4096)).Decode(&h) != nil || h.Name != tracker.Product || h.Version == "" {
		return errors.New("unexpected health response")
	}
	fmt.Printf("Server %s ready, reminders paused=%t\n", h.Version, h.Paused)
	if h.Version != tracker.Release {
		fmt.Println("Local and server versions differ.")
	}
	return nil
}
