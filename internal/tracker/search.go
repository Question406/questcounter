package tracker

import (
	"strings"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Limit each result type independently so a busy project cannot push out
// decisions and task history. Never search credentials or channel targets.
func (q boardTx) search(term string) []storage.Row {
	term = strings.TrimSpace(term)
	validation.Require(len([]rune(term)) <= 200, 422, "invalid_text")
	out := []storage.Row{}
	if term == "" {
		return out
	}
	add := func(query string, args ...any) { out = append(out, q.Rows(query, args...)...) }
	add(`SELECT 'project' kind, id project_id, id, name title, '' context FROM project
 WHERE instr(lower(name||' '||coalesce(description,'')),lower(?)) ORDER BY status,updated_at DESC LIMIT 6`, term)
	add(`SELECT 'task' kind,t.project_id,t.id,t.title,p.name context FROM task t JOIN project p ON p.id=t.project_id
 WHERE t.cancelled=0 AND (cast(t.id as text)=? OR instr(lower(t.title||' '||coalesce(t.description,'')),lower(?))
 OR EXISTS(SELECT 1 FROM check_item c WHERE c.task_id=t.id AND instr(lower(c.title),lower(?))))
 ORDER BY cast(t.id as text)=? DESC,t.updated_at DESC LIMIT 12`, strings.TrimPrefix(term, "#"), term, term, strings.TrimPrefix(term, "#"))
	add(`SELECT 'note' kind,k.project_id,k.id,k.title,p.name context FROM project_knowledge k JOIN project p ON p.id=k.project_id
 WHERE instr(lower(k.title||' '||k.content||' '||k.tags),lower(?)) ORDER BY k.created_at DESC LIMIT 8`, term)
	add(`WITH entries AS (
 SELECT task_id,note body,created_at dt FROM task_log UNION ALL
 SELECT task_id,summary,completed_at FROM task_completion_evidence UNION ALL
 SELECT task_id,person||' '||subject,datetime(follow_at,'unixepoch') FROM task_alert WHERE person<>'')
 SELECT DISTINCT 'history' kind,t.project_id,t.id,t.title,substr(e.body,1,120) context
 FROM entries e JOIN task t ON t.id=e.task_id WHERE t.cancelled=0 AND instr(lower(e.body),lower(?))
 ORDER BY e.dt DESC LIMIT 8`, term)
	add(`SELECT 'rule' kind,r.project_id,r.id,r.title,p.name context FROM rule r JOIN project p ON p.id=r.project_id
 WHERE instr(lower(r.title),lower(?)) AND r.archived=0 AND r.id NOT IN (SELECT rule_id FROM task_alert WHERE person<>'') ORDER BY r.id DESC LIMIT 5`, term)
	add(`SELECT 'experiment' kind,x.project_id,x.id,x.title,p.name context FROM experiment x JOIN project p ON p.id=x.project_id
 WHERE x.archived=0 AND instr(lower(x.title||' '||x.hypothesis||' '||x.configuration||' '||x.baseline||' '||x.metrics||' '||x.criteria||' '||x.results||' '||x.conclusion||' '||x.next_step||' '||x.gpu),lower(?))
 ORDER BY x.day DESC,x.id DESC LIMIT 8`, term)
	add(`SELECT 'resource' kind,r.project_id,r.id,r.name title,p.name context FROM resource r JOIN project p ON p.id=r.project_id
 WHERE instr(lower(r.name||' '||r.kind),lower(?)) ORDER BY r.pinned DESC,r.id DESC LIMIT 6`, term)
	return out
}
