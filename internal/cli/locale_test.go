package cli

import (
	"encoding/json"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/Question406/questcounter/web/src/locales"
)

// Translation changes must keep every key and every interpolation token.
func TestCatalogParity(t *testing.T) {
	tokens := regexp.MustCompile(`\{[a-zA-Z0-9_]+\}`)
	read := func(locale string) map[string]string {
		b, err := locales.Catalog(locale)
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
