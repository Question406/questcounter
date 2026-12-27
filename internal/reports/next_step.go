package reports

import (
	"regexp"
	"strings"

	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

var nextLine = regexp.MustCompile(`(?im)^[\t >*#-]*(?:下一步|next steps?)[* \t]*(?:[:：·–—-][ \t*]*|[ \t]+)([^\r\n]+)`)

// Only consume an explicitly labelled action in the latest published update.
// Never infer one from a decision, a plan template, or a superseded note.
func projectNext(q storage.Tx, pid int64, day string) storage.Row {
	notes := q.Rows(`SELECT id,progress_date AS day,title,content FROM project_knowledge
 WHERE project_id=? AND kind='CONVENTION' AND status='ACTIVE' AND progress_date<>'' AND progress_date<=?
 ORDER BY progress_date DESC,id DESC LIMIT 1`, pid, day)
	if len(notes) == 0 {
		return nil
	}
	n := notes[0]
	match := nextLine.FindStringSubmatch(n.Str("content"))
	if len(match) == 0 {
		return nil
	}
	value := strings.TrimSpace(match[1])
	switch validation.Normalize(strings.Trim(value, "* ·：:。.")) {
	case "", "待定", "暂无", "暫無", "无", "無", "未定", "tbd", "n/a", "none", "-", "—":
		return nil
	}
	return storage.Row{"id": n["id"], "kind": "progress", "title": value, "detail": n["title"], "recorded": n["day"], "day": ""}
}
