package tracker

import (
	"encoding/json"
	"regexp"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// Drafts are board-wide. Keep tombstones to prevent a disconnected browser
// from reviving a draft another device already discarded or submitted.
var editorKey = regexp.MustCompile(`^(project|task|note|experiment|weekly|capture|resource|reminder):[0-9:.-]{1,78}$`)

func (q boardTx) editorDraft(key string) storage.Row {
	validation.Require(editorKey.MatchString(key), 422, "invalid_text")
	r := q.Rows("SELECT content,updated_at,version FROM editor_draft WHERE slot=?", key)
	if len(r) == 0 {
		return storage.Row{"content": "", "version": int64(0)}
	}
	return r[0]
}

func (q boardTx) syncDraft(a command.Input) storage.Row {
	d := q.editorDraft(a.DraftKey)
	validation.Version(a.ExpectedVersion, d.Num("version"))
	if a.Content != "" {
		var payload map[string]any
		validation.Require(len(a.Content) <= 1024*1024 && json.Unmarshal([]byte(a.Content), &payload) == nil && payload != nil, 422, "invalid_text")
	}
	q.Run(`INSERT INTO editor_draft VALUES(?,?,?,1) ON CONFLICT(slot) DO UPDATE SET
 content=excluded.content,updated_at=excluded.updated_at,version=version+1`, a.DraftKey, a.Content, storage.Now())
	return q.editorDraft(a.DraftKey)
}
