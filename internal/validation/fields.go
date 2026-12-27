package validation

import (
	"strings"
	"time"
)

// Normalize returns the case-insensitive lookup key for a name.
func Normalize(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// Text trims a required value and checks its length in runes.
func Text(s string, n int) string {
	s = strings.TrimSpace(s)
	Require(s != "" && len([]rune(s)) <= n, 422, "invalid_text")
	return s
}

// Date accepts an empty date or a valid ISO calendar day.
func Date(s string) string {
	if s != "" {
		_, e := time.Parse(time.DateOnly, s)
		Require(e == nil, 422, "date")
	}
	return s
}

// Version rejects missing or stale write preconditions.
func Version(v *int64, n int64) { Require(v != nil && *v == n, 409, "conflict") }

// ProgressDate recognizes dated progress titles in each supported language.
func ProgressDate(title string) string {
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
