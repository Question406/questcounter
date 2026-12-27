package httpapi

import (
	"testing"

	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/internal/tracker"
)

func TestLiveWhenDatabaseUnavailable(t *testing.T) {
	db := testkit.Fresh(t)
	h := NewHandler(tracker.New(db, tracker.Policy{}), "test", new(Events), nil)
	requestAPI(t, h, "GET", "health/ready", "", 200)
	testkit.Must(t, db.Close())
	requestAPI(t, h, "GET", "health", "", 200)
	requestAPI(t, h, "GET", "health/ready", "", 503)
}
