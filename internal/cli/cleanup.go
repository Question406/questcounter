package cli

import (
	"errors"
	"io"
	"log/slog"
	"net"
	"os"
)

// A cleanup failure does not undo a command the server has already accepted.
// Do not expose credential paths or transport addresses in diagnostics.
func closeResource(label string, c io.Closer) {
	if err := c.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		slog.Warn("could not close resource", "resource", label)
	}
}

func removeLocalFile(label, path string) {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		slog.Warn("could not remove local file", "resource", label)
	}
}
