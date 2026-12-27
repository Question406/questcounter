package testkit

import (
	"io"
	"net/http/httptest"
)

// DisconnectedWriter fails all body writes and counts attempts after disconnect.
type DisconnectedWriter struct {
	*httptest.ResponseRecorder
	Writes int
}

func (w *DisconnectedWriter) Write([]byte) (int, error) {
	w.Writes++
	return 0, io.ErrClosedPipe
}
