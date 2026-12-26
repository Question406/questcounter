package main

import (
	"github.com/Question406/questcounter/web"

	"encoding/json"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// Translation changes must keep every key and every interpolation token.
func TestCatalogParity(t *testing.T) {
	tokens := regexp.MustCompile(`\{[a-zA-Z0-9_]+\}`)
	read := func(locale string) map[string]string {
		b, err := web.Catalog(locale)
		must(t, err)
		var catalog map[string]string
		must(t, json.Unmarshal(b, &catalog))
		return catalog
	}
	base := read("en")
	for _, locale := range []string{"zh-CN", "zh-TW"} {
		translated := read(locale)
		want(t, len(translated), len(base))
		for key, value := range base {
			a, b := tokens.FindAllString(value, -1), tokens.FindAllString(translated[key], -1)
			slices.Sort(a)
			slices.Sort(b)
			if strings.TrimSpace(value) == "" || strings.TrimSpace(translated[key]) == "" || !slices.Equal(a, b) {
				t.Errorf("%s: missing text or mismatched placeholders for %s", locale, key)
			}
		}
	}
}

func TestOverviewLanguage(t *testing.T) {
	for tag, expected := range map[string]string{"zh_CN.UTF-8": "zh-CN", "zh": "zh-CN", "zh-Hant": "zh-TW", "zh_HK.UTF-8": "zh-TW", "en-US": "en", "C": "en", "fr": "en"} {
		want(t, overviewLanguage(tag), expected)
	}
	t.Setenv("LC_ALL", "zh_TW.UTF-8")
	t.Setenv("TRACKER_LANG", "en")
	en, err := overviewMessages()
	must(t, err)
	want(t, en.Overview, "Project overview")
	want(t, en.counts(1, 3, 2), "Tasks completed 1/3, blocked 2")
	t.Setenv("TRACKER_LANG", "")
	zh, err := overviewMessages()
	must(t, err)
	want(t, zh.Overview, "專案總覽")
	want(t, zh.counts(1, 3, 2), "任務完成 1/3，受阻 2")
}

func TestLatestProgressAcrossLanguages(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", args{Name: "Research"})
	add := func(title, kind string) {
		note := cmd(t, db, "submit_knowledge_draft", args{ProjectID: 1, Title: title, Kind: kind, Content: "entry"})
		cmd(t, db, "review_knowledge", args{ProjectID: 1, KnowledgeID: note.num("id"), Status: "ACTIVE", ExpectedRevision: 1})
	}
	latest := func() string {
		out, err := transaction(db, func(q query) any { return q.projects()[0]["latest"] })
		must(t, err)
		return out.(row).str("title")
	}
	add("项目进展 · 2027-02-01", "CONVENTION")
	add("Project progress · 2027-02-08", "CONVENTION")
	add("專案進展 · 2027-01-30", "CONVENTION")
	add("Project progress · 2027-03-10", "DECISION")
	add("项目进展 · upcoming", "CONVENTION")
	want(t, latest(), "Project progress · 2027-02-08")
	add("專案進展 · 2027-02-08", "CONVENTION")
	want(t, latest(), "專案進展 · 2027-02-08")
	add("项目进展 · 2027-02-09", "CONVENTION")
	want(t, latest(), "项目进展 · 2027-02-09")
}
