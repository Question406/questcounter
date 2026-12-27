package schema

import (
	"github.com/Question406/questcounter/internal/storage"
)

// InstallThrough creates historical fixtures using only the first n steps.
func InstallThrough(q storage.Tx, n int) {
	for _, step := range upgrades[:n] {
		step(q)
	}
}
