package httpapi

import (
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/internal/validation"
)

func number(raw string) int64 {
	v, e := strconv.ParseInt(raw, 10, 64)
	validation.Require(e == nil && v > 0, 400, "id")
	return v
}

func optionalNumber(raw string) int64 {
	if raw == "" {
		return 0
	}
	return number(raw)
}

func (s handler) read(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimSuffix(r.URL.Path, "/")
	if path == "/api/health" || path == "/api/health/ready" {
		if path == "/api/health/ready" && s.board.Ready(r.Context()) != nil {
			Respond(w, http.StatusServiceUnavailable, map[string]string{"error": "not_ready"})
			return
		}
		Respond(w, http.StatusOK, s.board.Health())
		return
	}
	opts := r.URL.Query()
	result, err := s.board.Read(r.Context(), func(view tracker.View) any { return lookup(view, path, opts) })
	if err != nil {
		failure(w, err)
		return
	}
	Respond(w, http.StatusOK, result)
}

func lookup(view tracker.View, path string, opts url.Values) any {
	zone := opts.Get("timezone")
	switch path {
	case "/api/draft":
		return view.Draft(opts.Get("key"))
	case "/api/channels":
		return view.Channels()
	case "/api/weekly":
		return view.Weekly(optionalNumber(opts.Get("project")), optionalNumber(opts.Get("draft")), zone)
	case "/api/project-health":
		return view.ProjectHealth(zone)
	case "/api/calendar":
		return view.Calendar(opts.Get("start"), opts.Get("end"), zone)
	case "/api/search":
		return view.Search(opts.Get("q"))
	case "/api/projects":
		return view.Projects()
	case "/api/snapshot":
		if opts.Get("project") == "" {
			return view.Snapshot(0, 0)
		}
		return view.Snapshot(number(opts.Get("project")), optionalNumber(opts.Get("task")))
	}
	parts := strings.Split(strings.TrimPrefix(path, "/api/projects/"), "/")
	validation.Require(len(parts) >= 2 && strings.HasPrefix(path, "/api/projects/"), 404, "not_found")
	project := view.Project(number(parts[0]))
	switch parts[1] {
	case "timeline":
		return project.Timeline(zone)
	case "experiments":
		if len(parts) == 3 {
			return project.Revisions(number(parts[2]))
		}
		return project.Experiments()
	case "resources":
		return project.Resources()
	case "board":
		return project.Board()
	case "reminders":
		return project.Reminders()
	case "dependencies":
		return project.Dependencies()
	case "knowledge":
		if len(parts) == 3 {
			return project.Entry(number(parts[2]))
		}
		return project.Knowledge(opts.Get("status"), opts.Get("query"), optionalNumber(opts.Get("limit")))
	case "tasks":
		validation.Require(len(parts) >= 3, 404, "not_found")
		detail := project.Task(number(parts[2]))
		if len(parts) == 4 && parts[3] == "history" {
			return detail["history"]
		}
		return detail
	}
	panic(validation.Error{Status: 404, Code: fmt.Sprintf("unknown path %s", path)})
}
