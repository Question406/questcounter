// Package licenses bundles the project license and third-party notices for the licenses command.
package licenses

import "embed"

//go:embed LICENSE-* DEPENDENCIES.txt
var Files embed.FS
