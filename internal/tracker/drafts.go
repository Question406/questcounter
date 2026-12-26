package tracker

import (
	"encoding/json"
	"regexp"
)

func installDrafts(q query) {
	q.exec("CREATE TABLE editor_draft(slot TEXT PRIMARY KEY, content TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL)")
}

// Drafts are board-wide. Keep tombstones to prevent a disconnected browser
// from reviving a draft another device already discarded or submitted.
var editorKey = regexp.MustCompile(`^(project|task|note|experiment|weekly|capture|resource|reminder):[0-9:.-]{1,78}$`)

func (q query) editorDraft(key string) row {
	require(editorKey.MatchString(key), 422, "invalid_text")
	r := q.rows("SELECT content,updated_at,version FROM editor_draft WHERE slot=?", key)
	if len(r) == 0 {
		return row{"content": "", "version": int64(0)}
	}
	return r[0]
}
func (q query) syncDraft(a args) row {
	d := q.editorDraft(a.DraftKey)
	version(a.ExpectedVersion, d.num("version"))
	if a.Content != "" {
		var payload map[string]any
		require(len(a.Content) <= 1024*1024 && json.Unmarshal([]byte(a.Content), &payload) == nil && payload != nil, 422, "invalid_text")
	}
	q.exec(`INSERT INTO editor_draft VALUES(?,?,?,1) ON CONFLICT(slot) DO UPDATE SET
 content=excluded.content,updated_at=excluded.updated_at,version=version+1`, a.DraftKey, a.Content, now())
	return q.editorDraft(a.DraftKey)
}
