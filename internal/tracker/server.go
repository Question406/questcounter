package tracker

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Question406/questcounter/internal/validation"
	"github.com/Question406/questcounter/web"
)

// Server owns a board's HTTP endpoints and reminder updates.
type Server struct {
	defaultAssignee    string
	sharedDetailsOwner string
	db                 *sql.DB
	token, session     string
	localHooks, paused bool
	mu                 sync.Mutex
	clients            map[chan struct{}]bool
}

func (s *Server) notify() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for ch := range s.clients {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}
func (s *Server) events(w http.ResponseWriter, r *http.Request) {
	ch := make(chan struct{}, 1)
	s.mu.Lock()
	s.clients[ch] = true
	s.mu.Unlock()
	defer func() { s.mu.Lock(); delete(s.clients, ch); s.mu.Unlock() }()
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("X-Accel-Buffering", "no")
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	msg := "data: sync\n\n"
	for {
		if _, e := io.WriteString(w, msg); e != nil {
			return
		}
		w.(http.Flusher).Flush()
		select {
		case <-ch:
			msg = "data: sync\n\n"
		case <-ticker.C:
			msg = ": ping\n\n"
		case <-r.Context().Done():
			return
		}
	}
}
func respond(w http.ResponseWriter, code int, out any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(out)
}
func failure(w http.ResponseWriter, err error) {
	var f validation.Error
	if errors.As(err, &f) {
		respond(w, f.Status, row{"error": f.Code})
		return
	}
	log.Print(err)
	respond(w, 500, row{"error": "server"})
}

// Loopback reports whether a host is local to this device.
func Loopback(host string) bool { return host == "localhost" || net.ParseIP(host).IsLoopback() }
func equal(a, b string) bool    { return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }
func (s *Server) authorize(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		if s.token == "" {
			host, _, _ := net.SplitHostPort(r.Host)
			remote, _, _ := net.SplitHostPort(r.RemoteAddr)
			if !Loopback(host) || !Loopback(remote) {
				respond(w, 403, row{"error": "host"})
				return
			}
		}
		if origin := r.Header.Get("Origin"); origin != "" {
			u, e := url.Parse(origin)
			if e != nil || u.Host != r.Host || (u.Scheme != "https" && u.Scheme != "http") {
				respond(w, 403, row{"error": "origin"})
				return
			}
		}
		if r.Method != "GET" && r.Method != "HEAD" && r.Header.Get("X-Tracker") != "1" {
			respond(w, 403, row{"error": "origin"})
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") && s.token != "" {
			cookie, e := r.Cookie("pt_session")
			valid := equal(r.Header.Get("Authorization"), "Bearer "+s.token)
			if !valid && (e != nil || !equal(cookie.Value, s.session)) {
				respond(w, 401, row{"error": "auth"})
				return
			}
			if valid && r.URL.Path == "/api/session" {
				http.SetCookie(w, &http.Cookie{Name: "pt_session", Value: s.session, Path: "/api", HttpOnly: true, Secure: r.TLS != nil || strings.HasPrefix(r.Header.Get("Origin"), "https://"), SameSite: http.SameSiteStrictMode})
			}
		}
		next.ServeHTTP(w, r)
	})
}
func (s *Server) Handler() http.Handler {
	s.clients = map[chan struct{}]bool{}
	s.session = rand.Text()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/events", s.events)
	mux.HandleFunc("POST /api/attachments", s.upload)
	mux.HandleFunc("GET /api/attachments/{id}", s.download)
	mux.HandleFunc("POST /api/session", func(w http.ResponseWriter, r *http.Request) { respond(w, 200, row{"ok": true}) })
	mux.HandleFunc("POST /api/call/{op}", func(w http.ResponseWriter, r *http.Request) {
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
		dec.DisallowUnknownFields()
		var a args
		if dec.Decode(&a) != nil || dec.Decode(new(any)) != io.EOF {
			respond(w, 400, row{"error": "json"})
			return
		}
		if r.PathValue("op") == "check_claim" {
			v, err := transaction(s.db, func(q query) any {
				return row{"valid": q.number("SELECT count(*) FROM task WHERE id=? AND claim_hash=?", a.TaskID, hash(a.ClaimToken)) == 1}
			})
			if err != nil {
				failure(w, err)
			} else {
				respond(w, 200, v)
			}
			return
		}
		if r.PathValue("op") == "test_channel" {
			c, e := transaction(s.db, func(q query) any {
				channel := q.one("SELECT * FROM channel WHERE id=? AND enabled=1", a.ChannelID)
				version(a.Version, channel.num("version"))
				validateHook(channel.str("target"), s.localHooks)
				return channel.str("target")
			})
			if e != nil {
				failure(w, e)
				return
			}
			ok, msg := (scheduler{db: s.db, local: s.localHooks}).send(r.Context(), row{"title": "QuestCounter test", "target": c, "eventId": "test-" + rand.Text(), "due": time.Now().Unix()})
			respond(w, 200, row{"ok": ok, "result": msg})
			return
		}
		if r.PathValue("op") == "preview_rule" && a.Rule != nil {
			runs, err := transaction(s.db, func(q query) any { return a.Rule.Preview(time.Now().Unix()) })
			if err != nil {
				failure(w, err)
			} else {
				respond(w, 200, row{"runs": runs})
			}
			return
		}
		a.defaultAssignee = s.defaultAssignee
		a.sharedDetailsOwner = s.sharedDetailsOwner
		result, e := transaction(s.db, func(q query) any {
			client := r.Header.Get("X-Undo-Session")
			if r.PathValue("op") == "undo" {
				return q.undo(client, a.UndoKey)
			}
			return q.withUndo(r.PathValue("op"), a, s.localHooks, client)
		})
		if e != nil {
			failure(w, e)
			return
		}
		if r.PathValue("op") != "sync_draft" {
			s.notify()
		}
		respond(w, 200, result)
	})
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, r *http.Request) {
		result, e := transaction(s.db, func(q query) any { return s.read(q, r) })
		if e != nil {
			failure(w, e)
			return
		}
		respond(w, 200, result)
	})
	mux.Handle("GET /", http.FileServerFS(web.Dist()))
	return s.authorize(mux)
}
func number(raw string) int64 {
	v, e := strconv.ParseInt(raw, 10, 64)
	require(e == nil && v > 0, 400, "id")
	return v
}
func (s *Server) taskDetail(q query, project row, id int64) row {
	t := q.detail(project.num("id"), id)
	t["followups"] = q.followups(id)
	t["sharedDetails"] = project["status"] == "ACTIVE" && sharesTaskDetails(t, s.sharedDetailsOwner)
	return t
}

func (s *Server) read(q query, r *http.Request) any {
	opts := r.URL.Query()
	path := strings.TrimSuffix(r.URL.Path, "/")
	switch path {
	case "/api/health", "/api/health/ready":
		return row{"name": Product, "version": Release, "paused": s.paused}
	case "/api/draft":
		return q.editorDraft(opts.Get("key"))
	case "/api/channels":
		return q.channels(s.localHooks)
	case "/api/weekly":
		scope := int64(0)
		if opts.Get("project") != "" {
			scope = number(opts.Get("project"))
		}
		if opts.Get("draft") != "" {
			return q.one("SELECT * FROM weekly_draft WHERE scope=? AND id=?", scope, number(opts.Get("draft")))
		}
		return q.weekly(scope, time.Now().In(viewerZone(opts.Get("timezone"))))
	case "/api/project-health":
		return q.projectHealth(time.Now().In(viewerZone(opts.Get("timezone"))))
	case "/api/calendar":
		return q.calendar(opts.Get("start"), opts.Get("end"), viewerZone(opts.Get("timezone")))
	case "/api/search":
		return q.search(opts.Get("q"))
	case "/api/projects":
		return q.projects()
	case "/api/snapshot":
		out := row{"projects": q.projects(), "paused": s.paused, "defaultAssignee": s.defaultAssignee,
			"inbox": q.inbox(false), "seen": q.inbox(true)}
		if opts.Get("project") == "" {
			out["agenda"] = q.agenda()
			out["followups"] = q.followups(0)
			out["reviews"] = q.rows("SELECT k.id,k.title,k.review_date,k.project_id FROM project_knowledge k JOIN project p ON p.id=k.project_id WHERE k.status='ACTIVE' AND p.status='ACTIVE' AND k.review_date<>''")
		}
		if opts.Get("project") != "" {
			pid := number(opts.Get("project"))
			board := q.board(pid)
			out["board"] = board
			out["notes"] = q.rows("SELECT * FROM project_knowledge WHERE project_id=? ORDER BY id DESC", pid)
			out["reminders"] = q.reminders(pid)
			out["notifications"] = q.channels(s.localHooks)
			if raw := opts.Get("task"); raw != "" {
				out["detail"] = s.taskDetail(q, board, number(raw))
			}
		}
		return out
	}
	parts := strings.Split(strings.TrimPrefix(path, "/api/projects/"), "/")
	require(len(parts) >= 2 && strings.HasPrefix(path, "/api/projects/"), 404, "not_found")
	pid := number(parts[0])
	project := q.project(pid)
	switch parts[1] {
	case "timeline":
		return q.timeline(pid, viewerZone(opts.Get("timezone")))
	case "experiments":
		if len(parts) == 3 {
			return q.revisions(pid, number(parts[2]))
		}
		return q.experiments(pid)
	case "resources":
		return q.resources(pid)
	case "board":
		return q.board(pid)
	case "reminders":
		return q.reminders(pid)
	case "dependencies":
		nodes := q.rows("SELECT id,title,status,category,assignee FROM task WHERE project_id=? AND cancelled=0", pid)
		edges := q.deps(pid)
		waiting := map[int64]bool{}
		for _, d := range edges {
			if d["prerequisiteStatus"] != "DONE" {
				waiting[d.num("taskId")] = true
			}
		}
		for _, n := range nodes {
			n["claimable"] = n["status"] == "TODO" && !waiting[n.num("id")]
		}
		return row{"edges": edges, "nodes": nodes}
	case "knowledge":
		if len(parts) == 3 {
			return q.one("SELECT * FROM project_knowledge WHERE project_id=? AND id=?", pid, number(parts[2]))
		}
		status := opts.Get("status")
		if status == "" {
			status = "ACTIVE"
		}
		limit := int64(100)
		if opts.Get("limit") != "" {
			limit = number(opts.Get("limit"))
		}
		return q.rows("SELECT *,substr(content,1,200) AS summary FROM project_knowledge WHERE project_id=? AND status=? AND instr(lower(title||content),lower(?))>0 ORDER BY id DESC LIMIT ?", pid, status, opts.Get("query"), limit)
	case "tasks":
		require(len(parts) >= 3, 404, "not_found")
		t := s.taskDetail(q, project, number(parts[2]))
		if len(parts) == 4 && parts[3] == "history" {
			return t["history"]
		}
		return t
	}
	panic(validation.Error{Status: 404, Code: fmt.Sprintf("unknown path %s", path)})
}
