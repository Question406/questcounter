package tracker

import (
	"encoding/json"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
	"github.com/Question406/questcounter/web/src/locales"
)

func originalTemplate(body, assignee string) bool {
	content := strings.Join(strings.Fields(body), " ")
	for _, lang := range []string{"en", "zh-CN", "zh-TW"} {
		raw, err := locales.Catalog(lang)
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

func (q boardTx) progressFields(pid, id int64, a command.Input) {
	d := ""
	if a.Kind == "CONVENTION" {
		d = validation.Date(a.ProgressDate)
		if d == "" {
			d = validation.ProgressDate(a.Title)
		}
	}
	if a.Supersedes != nil {
		q.One("SELECT id FROM project_knowledge WHERE project_id=? AND id=? AND status='ACTIVE'", pid, *a.Supersedes)
	}
	q.Run("UPDATE project_knowledge SET progress_date=?,review_date=?,supersedes=? WHERE id=?", d, validation.Date(a.ReviewDate), a.Supersedes, id)
}
