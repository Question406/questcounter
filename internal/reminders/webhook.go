package reminders

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func validTarget(raw string, local bool) bool {
	u, e := url.Parse(raw)
	if e != nil || u.Host == "" || u.User != nil || u.Fragment != "" {
		return false
	}
	if local && u.Scheme == "http" && net.ParseIP(u.Hostname()).IsLoopback() {
		return true
	}
	return u.Scheme == "https" && slices.Contains(strings.Split(os.Getenv("TRACKER_WEBHOOK_HOSTS"), ","), u.Host)
}

func mask(i int, raw string) string {
	u, _ := url.Parse(raw)
	return fmt.Sprintf("#%d %s", i+1, u.Host)
}

func validateHook(target string, local bool) {
	u, err := url.Parse(target)
	validation.Require(err == nil && len(target) <= 4096 && u.Hostname() != "" && u.User == nil && u.Fragment == "" && (u.Scheme == "https" || local && u.Scheme == "http"), 422, "hookFormat")
	validation.Require(validTarget(target, local), 422, "hookHost")
}

var hookClient = &http.Client{Timeout: 6 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func send(ctx context.Context, local bool, d storage.Row) (bool, string) {
	target := d.Str("target")
	if target == "board" {
		return true, "OK"
	}
	if !validTarget(target, local) {
		return false, "target disabled"
	}
	body, _ := json.Marshal(storage.Row{"eventId": d["eventId"], "projectId": d["projectId"], "ruleId": d["ruleId"], "title": d["title"], "due": d["due"]})
	req, err := http.NewRequestWithContext(ctx, "POST", target, bytes.NewReader(body))
	if err != nil {
		return false, "invalid URL"
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", d.Str("eventId"))
	resp, err := hookClient.Do(req)
	if err != nil {
		return false, "network error"
	}
	// A response status already records delivery. Retrying on a close error
	// could send the same reminder twice.
	if err := resp.Body.Close(); err != nil {
		slog.Debug("webhook response close failed", "status", resp.StatusCode)
	}
	return resp.StatusCode >= 200 && resp.StatusCode < 300, fmt.Sprintf("HTTP %d", resp.StatusCode)
}

// TestChannel validates a saved channel and sends a probe outside the transaction.
func TestChannel(ctx context.Context, db *sql.DB, local bool, a command.Input) (storage.Row, error) {
	target, err := storage.Transact(ctx, db, func(q storage.Tx) string {
		channel := q.One("SELECT * FROM channel WHERE id=? AND enabled=1", a.ChannelID)
		validation.Version(a.Version, channel.Num("version"))
		validateHook(channel.Str("target"), local)
		return channel.Str("target")
	})
	if err != nil {
		return nil, err
	}
	ok, msg := send(ctx, local, storage.Row{"title": "QuestCounter test", "target": target, "eventId": "test-" + rand.Text(), "due": time.Now().Unix()})
	return storage.Row{"ok": ok, "result": msg}, nil
}
