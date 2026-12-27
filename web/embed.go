// Package web provides the compiled frontend to application entry points.
package web

import (
	"embed"
	"io/fs"
)

//go:embed dist
var assets embed.FS

// Dist returns the production site rooted at its index page.
func Dist() fs.FS {
	site, err := fs.Sub(assets, "dist")
	if err != nil {
		panic(err)
	}
	return site
}
