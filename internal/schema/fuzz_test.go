package schema_test

import (
	"bytes"
	"testing"

	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/testkit"
)

func FuzzSnapshotImport(f *testing.F) {
	f.Add([]byte(`{"format":"tracker-h2-v1","tables":{}}`))
	f.Add([]byte(`{"format":"tracker-h2-v1","tables":{"project":[{"id":1,"name":"test","normalized_name":"test","description":null,"status":"ACTIVE","created_at":"today","updated_at":"today"}]}}`))
	f.Add([]byte(`{} {}`))
	f.Fuzz(func(t *testing.T, data []byte) {
		if len(data) > 32768 {
			return
		}
		db := testkit.Fresh(t)
		if _, err := schema.Import(db, bytes.NewReader(data)); err != nil {
			testkit.Count(t, db, "SELECT count(*) FROM project", 0)
			testkit.Count(t, db, "SELECT count(*) FROM task", 0)
		}
	})
}
