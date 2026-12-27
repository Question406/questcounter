package tracker

import (
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/httpapi"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
	"github.com/Question406/questcounter/web"
)

// Server owns a board's HTTP endpoints and reminder updates.
type Server struct {
	defaultAssignee    string
	sharedDetailsOwner string
	db                 *sql.DB
	token              string
	localHooks, paused bool
	events             httpapi.Events
}

func failure(w http.ResponseWriter, err error) {
	var f validation.Error
	if errors.As(err, &f) {
		httpapi.Respond(w, f.Status, storage.Row{"error": f.Code})
		return
	}
	log.Print(err)
	httpapi.Respond(w, 500, storage.Row{"error": "server"})
}

// Handler serves this board's API and embedded frontend.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /api/events", &s.events)
	mux.HandleFunc("POST /api/attachments", s.upload)
	mux.HandleFunc("GET /api/attachments/{id}", s.download)
	mux.HandleFunc("POST /api/session", func(w http.ResponseWriter, r *http.Request) { httpapi.Respond(w, 200, storage.Row{"ok": true}) })
	mux.HandleFunc("POST /api/call/{op}", func(w http.ResponseWriter, r *http.Request) {
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20))
		dec.DisallowUnknownFields()
		var a command.Input
		if dec.Decode(&a) != nil || dec.Decode(new(any)) != io.EOF {
			httpapi.Respond(w, 400, storage.Row{"error": "json"})
			return
		}
		if r.PathValue("op") == "check_claim" {
			v, err := transaction(s.db, func(q query) any {
				return storage.Row{"valid": q.Number("SELECT count(*) FROM task WHERE id=? AND claim_hash=?", a.TaskID, hash(a.ClaimToken)) == 1}
			})
			if err != nil {
				failure(w, err)
			} else {
				httpapi.Respond(w, 200, v)
			}
			return
		}
		if r.PathValue("op") == "test_channel" {
			c, e := transaction(s.db, func(q query) any {
				channel := q.One("SELECT * FROM channel WHERE id=? AND enabled=1", a.ChannelID)
				validation.Version(a.Version, channel.Num("version"))
				validateHook(channel.Str("target"), s.localHooks)
				return channel.Str("target")
			})
			if e != nil {
				failure(w, e)
				return
			}
			ok, msg := (scheduler{db: s.db, local: s.localHooks}).send(r.Context(), storage.Row{"title": "QuestCounter test", "target": c, "eventId": "test-" + rand.Text(), "due": time.Now().Unix()})
			httpapi.Respond(w, 200, storage.Row{"ok": ok, "result": msg})
			return
		}
		if r.PathValue("op") == "preview_rule" && a.Rule != nil {
			runs, err := transaction(s.db, func(q query) any { return a.Rule.Preview(time.Now().Unix()) })
			if err != nil {
				failure(w, err)
			} else {
				httpapi.Respond(w, 200, storage.Row{"runs": runs})
			}
			return
		}
		result, e := transaction(s.db, func(q query) any {
			q.policy = Policy{DefaultAssignee: s.defaultAssignee, SharedDetailsOwner: s.sharedDetailsOwner, LocalHooks: s.localHooks}
			client := r.Header.Get("X-Undo-Session")
			if r.PathValue("op") == "undo" {
				return q.undo(client, a.UndoKey)
			}
			return q.withUndo(r.PathValue("op"), a, client)
		})
		if e != nil {
			failure(w, e)
			return
		}
		if r.PathValue("op") != "sync_draft" {
			s.events.Notify()
		}
		httpapi.Respond(w, 200, result)
	})
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, r *http.Request) {
		result, e := transaction(s.db, func(q query) any { return s.read(q, r) })
		if e != nil {
			failure(w, e)
			return
		}
		httpapi.Respond(w, 200, result)
	})
	mux.Handle("GET /", http.FileServerFS(web.Dist()))
	return httpapi.Protect(s.token, mux)
}

func number(raw string) int64 {
	v, e := strconv.ParseInt(raw, 10, 64)
	validation.Require(e == nil && v > 0, 400, "id")
	return v
}

func (s *Server) taskDetail(q query, project storage.Row, id int64) storage.Row {
	t := q.detail(project.Num("id"), id)
	t["followups"] = q.followups(id)
	t["sharedDetails"] = project["status"] == "ACTIVE" && sharesTaskDetails(t, s.sharedDetailsOwner)
	return t
}

func (s *Server) read(q query, r *http.Request) any {
	opts := r.URL.Query()
	path := strings.TrimSuffix(r.URL.Path, "/")
	switch path {
	case "/api/health", "/api/health/ready":
		return storage.Row{"name": Product, "version": Release, "paused": s.paused}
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
			return q.One("SELECT * FROM weekly_draft WHERE scope=? AND id=?", scope, number(opts.Get("draft")))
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
		out := storage.Row{"projects": q.projects(), "paused": s.paused, "defaultAssignee": s.defaultAssignee,
			"inbox": q.inbox(false), "seen": q.inbox(true)}
		if opts.Get("project") == "" {
			out["agenda"] = q.agenda()
			out["followups"] = q.followups(0)
			out["reviews"] = q.Rows("SELECT k.id,k.title,k.review_date,k.project_id FROM project_knowledge k JOIN project p ON p.id=k.project_id WHERE k.status='ACTIVE' AND p.status='ACTIVE' AND k.review_date<>''")
		}
		if opts.Get("project") != "" {
			pid := number(opts.Get("project"))
			board := q.board(pid)
			out["board"] = board
			out["notes"] = q.Rows("SELECT * FROM project_knowledge WHERE project_id=? ORDER BY id DESC", pid)
			out["reminders"] = q.reminders(pid)
			out["notifications"] = q.channels(s.localHooks)
			if raw := opts.Get("task"); raw != "" {
				out["detail"] = s.taskDetail(q, board, number(raw))
			}
		}
		return out
	}
	parts := strings.Split(strings.TrimPrefix(path, "/api/projects/"), "/")
	validation.Require(len(parts) >= 2 && strings.HasPrefix(path, "/api/projects/"), 404, "not_found")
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
		nodes := q.Rows("SELECT id,title,status,category,assignee FROM task WHERE project_id=? AND cancelled=0", pid)
		edges := q.deps(pid)
		waiting := map[int64]bool{}
		for _, d := range edges {
			if d["prerequisiteStatus"] != "DONE" {
				waiting[d.Num("taskId")] = true
			}
		}
		for _, n := range nodes {
			n["claimable"] = n["status"] == "TODO" && !waiting[n.Num("id")]
		}
		return storage.Row{"edges": edges, "nodes": nodes}
	case "knowledge":
		if len(parts) == 3 {
			return q.One("SELECT * FROM project_knowledge WHERE project_id=? AND id=?", pid, number(parts[2]))
		}
		status := opts.Get("status")
		if status == "" {
			status = "ACTIVE"
		}
		limit := int64(100)
		if opts.Get("limit") != "" {
			limit = number(opts.Get("limit"))
		}
		return q.Rows("SELECT *,substr(content,1,200) AS summary FROM project_knowledge WHERE project_id=? AND status=? AND instr(lower(title||content),lower(?))>0 ORDER BY id DESC LIMIT ?", pid, status, opts.Get("query"), limit)
	case "tasks":
		validation.Require(len(parts) >= 3, 404, "not_found")
		t := s.taskDetail(q, project, number(parts[2]))
		if len(parts) == 4 && parts[3] == "history" {
			return t["history"]
		}
		return t
	}
	panic(validation.Error{Status: 404, Code: fmt.Sprintf("unknown path %s", path)})
}
