package httpapi

import (
	"os"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestHealthGolden(t *testing.T) {
	h := NewHandler(tracker.New(testkit.Fresh(t), tracker.Policy{Paused: true}), "test", new(Events), nil)
	want, err := os.ReadFile("testdata/health.golden")
	testkit.Must(t, err)
	for _, path := range []string{"health", "health/ready"} {
		got := requestAPI(t, h, "GET", path, "", 200)
		testkit.Want(t, got, strings.ReplaceAll(string(want), "$VERSION", tracker.Release))
	}
}
