package tracker

import (
	"encoding/json"
	"regexp"
	"strings"
	"time"

	"github.com/Question406/questcounter/web"
)

func installProgress(q query) {
	q.exec(`ALTER TABLE project_knowledge ADD COLUMN progress_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE project_knowledge ADD COLUMN review_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE project_knowledge ADD COLUMN supersedes INTEGER REFERENCES project_knowledge;`)
	q.backfill()
}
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
	for _, n := range q.rows("SELECT id,title FROM project_knowledge WHERE kind='CONVENTION' AND progress_date=''") {
		if d := legacyDate(n.str("title")); d != "" {
			q.exec("UPDATE project_knowledge SET progress_date=? WHERE id=?", d, n["id"])
		}
	}
}
func originalTemplate(body, assignee string) bool {
	content := strings.Join(strings.Fields(body), " ")
	for _, lang := range []string{"en", "zh-CN", "zh-TW"} {
		raw, err := web.Catalog(lang)
		check(err)
		var templates struct{ Snapshot, DecisionTemplate string }
		check(json.Unmarshal(raw, &templates))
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
func (q query) progressFields(pid, id int64, a args) {
	d := ""
	if a.Kind == "CONVENTION" {
		d = date(a.ProgressDate)
		if d == "" {
			d = legacyDate(a.Title)
		}
	}
	if a.Supersedes != nil {
		q.one("SELECT id FROM project_knowledge WHERE project_id=? AND id=? AND status='ACTIVE'", pid, *a.Supersedes)
	}
	q.exec("UPDATE project_knowledge SET progress_date=?,review_date=?,supersedes=? WHERE id=?", d, date(a.ReviewDate), a.Supersedes, id)
}

func (q query) projectState(a args) row {
	p := q.project(a.ProjectID)
	version(a.Version, p.num("version"))
	require(a.Status == "ARCHIVED" || a.Status == "ACTIVE", 422, "transition")
	require(p.str("status") != a.Status, 422, "transition")
	if a.Status == "ARCHIVED" {
		for _, r := range q.rows("SELECT a.task_id,a.rule_id FROM task_alert a JOIN rule r ON r.id=a.rule_id WHERE r.project_id=? AND a.closed=0 AND a.person<>''", a.ProjectID) {
			q.stopAlerts(r.num("taskId"), r.num("ruleId"))
		}
		q.exec("UPDATE rule SET enabled=0,version=version+1 WHERE project_id=?", a.ProjectID)
		q.exec("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE status IN ('sending','pending') AND rule_id IN (SELECT id FROM rule WHERE project_id=?)", a.ProjectID)
	}
	q.exec("UPDATE project SET status=?,version=version+1,updated_at=? WHERE id=?", a.Status, now(), a.ProjectID)
	return q.project(a.ProjectID)
}

// Only send fields needed by the cross-project queue. Evidence stays on demand.
func (q query) agenda() []row {
	return q.rows(`SELECT t.id,t.project_id,t.title,t.status,t.due,t.assignee,t.version,t.plan_date,t.day_pinned,t.day_order,` + checkCounts + `,b.review_date,
 (SELECT count(DISTINCT child) FROM (
 SELECT d.task_id child FROM task_dependency d WHERE d.depends_on_task_id=t.id
 UNION SELECT e.task_id FROM task_block_dependency bd JOIN task_block_event e ON e.id=bd.block_event_id WHERE bd.blocking_task_id=t.id AND e.cleared_at IS NULL
 ) x JOIN task k ON k.id=x.child WHERE k.cancelled=0 AND k.status<>'DONE') AS dependents
 FROM task t JOIN project p ON p.id=t.project_id LEFT JOIN task_block_event b ON b.id=t.current_block_event_id
 WHERE p.status='ACTIVE' AND t.cancelled=0 ORDER BY t.id`)
}

var nextLine = regexp.MustCompile(`(?im)^[\t >*#-]*(?:下一步|next steps?)[* \t]*(?:[:：·–—-][ \t*]*|[ \t]+)([^\r\n]+)`)

// Only consume an explicitly labelled action in the latest published update.
// Never infer one from a decision, a plan template, or a superseded note.
func (q query) projectNext(pid int64, day string) row {
	notes := q.rows(`SELECT id,progress_date AS day,title,content FROM project_knowledge
 WHERE project_id=? AND kind='CONVENTION' AND status='ACTIVE' AND progress_date<>'' AND progress_date<=?
 ORDER BY progress_date DESC,id DESC LIMIT 1`, pid, day)
	if len(notes) == 0 {
		return nil
	}
	n := notes[0]
	match := nextLine.FindStringSubmatch(n.str("content"))
	if len(match) == 0 {
		return nil
	}
	value := strings.TrimSpace(match[1])
	switch normalize(strings.Trim(value, "* ·：:。.")) {
	case "", "待定", "暂无", "暫無", "无", "無", "未定", "tbd", "n/a", "none", "-", "—":
		return nil
	}
	return row{"id": n["id"], "kind": "progress", "title": value, "detail": n["title"], "recorded": n["day"], "day": ""}
}
