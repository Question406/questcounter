package cli

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/Question406/questcounter/web/src/locales"
)

// The CLI and browser share the same wording. Machine-readable API output
// always uses the original field names, status codes and user content.
type overviewText struct {
	Overview       string
	OverviewCounts string
}

func overviewLanguage(tag string) string {
	tag = strings.ReplaceAll(strings.ToLower(strings.SplitN(tag, ".", 2)[0]), "_", "-")
	if tag != "zh" && !strings.HasPrefix(tag, "zh-") {
		return "en"
	}
	for _, part := range strings.Split(tag, "-") {
		switch part {
		case "hans":
			return "zh-CN"
		case "hant", "tw", "hk", "mo":
			return "zh-TW"
		}
	}
	return "zh-CN"
}

func overviewMessages() (overviewText, error) {
	tag := env("TRACKER_LANG", env("LC_ALL", env("LC_MESSAGES", env("LANG", "en"))))
	raw, err := locales.Catalog(overviewLanguage(tag))
	if err != nil {
		return overviewText{}, err
	}
	var text overviewText
	err = json.Unmarshal(raw, &text)
	return text, err
}

func (m overviewText) counts(done, total, blocked int) string {
	return strings.NewReplacer(
		"{done}", strconv.Itoa(done),
		"{total}", strconv.Itoa(total),
		"{blocked}", strconv.Itoa(blocked),
	).Replace(m.OverviewCounts)
}
