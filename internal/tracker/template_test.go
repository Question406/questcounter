package tracker

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/Question406/questcounter/web/src/locales"
)

func TestDefaultAssigneeTemplate(t *testing.T) {
	for _, lang := range []string{"en", "zh-CN", "zh-TW"} {
		b, err := locales.Catalog(lang)
		if err != nil {
			t.Fatal(err)
		}
		var catalog map[string]string
		if err := json.Unmarshal(b, &catalog); err != nil {
			t.Fatal(err)
		}
		filled := strings.ReplaceAll(catalog["snapshot"], "{assignee}", " · Alex")
		blank := strings.ReplaceAll(catalog["snapshot"], "{assignee}", "")
		if !strings.Contains(filled, "Alex") || !originalTemplate(filled, "Alex") || !originalTemplate(blank, "Alex") || !originalTemplate(catalog["decisionTemplate"], "Alex") {
			t.Errorf("%s: an unedited template passed validation", lang)
		}
		if originalTemplate(filled+"\nReviewed", "Alex") {
			t.Errorf("%s: an edited template was still treated as empty", lang)
		}
	}
}
