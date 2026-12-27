package tracker

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
	"github.com/Question406/questcounter/web"
)

func legacyDate(title string) string {
	for _, prefix := range []string{"Project progress · ", "项目进展 · ", "專案進展 · "} {
		if strings.HasPrefix(title, prefix) && len(title) >= len(prefix)+10 {
			d := title[len(prefix) : len(prefix)+10]
			if _, err := time.Parse(time.DateOnly, d); err == nil {
				return d
			}
		}
	}
	return ""
}

func (q query) backfill() {
	for _, n := range q.Rows("SELECT id,title FROM project_knowledge WHERE kind='CONVENTION' AND progress_date=''") {
		if d := legacyDate(n.Str("title")); d != "" {
			q.Run("UPDATE project_knowledge SET progress_date=? WHERE id=?", d, n["id"])
		}
	}
}

func originalTemplate(body, assignee string) bool {
	content := strings.Join(strings.Fields(body), " ")
	for _, lang := range []string{"en", "zh-CN", "zh-TW"} {
		raw, err := web.Catalog(lang)
		storage.Must(err)
		var templates struct{ Snapshot, DecisionTemplate string }
		storage.Must(json.Unmarshal(raw, &templates))
		blank := strings.ReplaceAll(templates.Snapshot, "{assignee}", "")
		filled := strings.ReplaceAll(templates.Snapshot, "{assignee}", " · "+assignee)
		for _, v := range []string{blank, filled, templates.DecisionTemplate} {
			if content == strings.Join(strings.Fields(v), " ") {
				return true
			}
		}
	}
	return false
}

func (q query) progressFields(pid, id int64, a command.Input) {
	d := ""
	if a.Kind == "CONVENTION" {
		d = validation.Date(a.ProgressDate)
		if d == "" {
			d = legacyDate(a.Title)
		}
	}
	if a.Supersedes != nil {
		q.One("SELECT id FROM project_knowledge WHERE project_id=? AND id=? AND status='ACTIVE'", pid, *a.Supersedes)
	}
	q.Run("UPDATE project_knowledge SET progress_date=?,review_date=?,supersedes=? WHERE id=?", d, validation.Date(a.ReviewDate), a.Supersedes, id)
}

// Only send fields needed by the cross-project queue. Evidence stays on demand.
func (q query) agenda() []storage.Row {
	return q.Rows(`SELECT t.id,t.project_id,t.title,t.status,t.due,t.assignee,t.version,t.plan_date,t.day_pinned,t.day_order,` + checkCounts + `,b.review_date,
 (SELECT count(DISTINCT child) FROM (
 SELECT d.task_id child FROM task_dependency d WHERE d.depends_on_task_id=t.id
 UNION SELECT e.task_id FROM task_block_dependency bd JOIN task_block_event e ON e.id=bd.block_event_id WHERE bd.blocking_task_id=t.id AND e.cleared_at IS NULL
 ) x JOIN task k ON k.id=x.child WHERE k.cancelled=0 AND k.status<>'DONE') AS dependents
 FROM task t JOIN project p ON p.id=t.project_id LEFT JOIN task_block_event b ON b.id=t.current_block_event_id
 WHERE p.status='ACTIVE' AND t.cancelled=0 ORDER BY t.id`)
}
