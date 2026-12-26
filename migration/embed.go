// Package migration describes the column order for importing an exported board.
package migration

import _ "embed"

//go:embed columns.txt
var Columns string
