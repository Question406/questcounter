package cli

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/httpapi"
)

func printJSON(v any) error {
	e := json.NewEncoder(os.Stdout)
	e.SetIndent("", "  ")
	return e.Encode(v)
}

func validateBase(base string) error {
	u, err := url.Parse(base)
	if err != nil || u.Hostname() == "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return errors.New("invalid board URL")
	}
	if u.Scheme == "https" || u.Scheme == "http" && httpapi.Loopback(u.Hostname()) {
		return nil
	}
	return errors.New("use HTTPS or loopback")
}

func (cfg config) client(a []string) error {
	base := cfg.baseURL()
	if err := validateBase(base); err != nil {
		return err
	}
	path := "/api/health"
	method := "GET"
	var body []byte
	var err error
	var op string
	claims := newClaims(cfg.dir, base)
	switch a[0] {
	case "overview":
		path = "/api/projects"
	case "get":
		if len(a) != 2 || !strings.HasPrefix(a[1], "/api/") {
			return errors.New("usage: board get /api/path")
		}
		path = a[1]
	case "call":
		if len(a) < 2 || command.Lookup(a[1]) == "" {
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
		body, err = claims.prepare(body)
		if err != nil {
			return err
		}
	}
	req, err := http.NewRequest(method, base+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("X-Tracker", "1")
	req.Header.Set("Content-Type", "application/json")
	if cfg.token != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.token)
	}
	c := http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	defer closeResource("board response", resp.Body)
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	if resp.StatusCode != 200 {
		return fmt.Errorf("%s %s", resp.Status, data)
	}
	if a[0] == "overview" {
		return printOverview(base, data)
	}
	if op != "" {
		return claims.printResult(data)
	}
	var out json.RawMessage
	if err = json.Unmarshal(data, &out); err != nil {
		return err
	}
	return printJSON(out)
}
