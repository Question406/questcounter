// Package web provides the compiled frontend and the same catalogs used by the CLI.
package web

import (
	"embed"
	"io/fs"
)

//go:embed dist
var assets embed.FS

//go:embed src/locales/*.json
var messages embed.FS

// Dist returns the production site rooted at its index page.
func Dist() fs.FS {
	site, err := fs.Sub(assets, "dist")
	if err != nil {
		panic(err)
	}
	return site
}

// Catalog returns a bundled JSON translation by locale.
func Catalog(locale string) ([]byte, error) {
	return messages.ReadFile("src/locales/" + locale + ".json")
}
