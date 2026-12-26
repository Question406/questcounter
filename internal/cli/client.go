package cli

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/httpapi"
	"github.com/Question406/questcounter/internal/tracker"
)

func printJSON(v any) error {
	e := json.NewEncoder(os.Stdout)
	e.SetIndent("", "  ")
	return e.Encode(v)
}
func client(a []string) error {
	u, err := url.Parse(base())
	if err != nil || u.User != nil || u.Scheme != "https" && !(u.Scheme == "http" && httpapi.Loopback(u.Hostname())) {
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
