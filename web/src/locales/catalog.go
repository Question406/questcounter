// Package locales embeds the source translations shared by Go and React.
package locales

import "embed"

//go:embed *.json
var messages embed.FS

// Catalog returns a bundled JSON translation by locale.
func Catalog(locale string) ([]byte, error) {
	return messages.ReadFile(locale + ".json")
}
