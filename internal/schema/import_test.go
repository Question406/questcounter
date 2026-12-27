package schema_test

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
	"github.com/Question406/questcounter/migration"
)

func TestImportRoundTrip(t *testing.T) {
	source := testkit.Fresh(t)
	testkit.Call(t, source, "create_project", command.Input{Name: "synthetic"})
	testkit.Call(t, source, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "before"}, {Title: "after", DependsOnIndexes: []int{1}}}})
	claim := testkit.Call(t, source, "claim_task", command.Input{TaskID: 1, Version: new(int64(1)), Assignee: new("tester")})
	a := command.Input{TaskID: 1, ClaimToken: claim.Str("claimToken"), Detail: "review", BlockingTaskIDs: []int64{2}, Status: "IN_PROGRESS", Summary: "summary", CommitRef: "example", VerificationResults: []command.Verification{{Name: "smoke", Result: "PASSED"}}}
	testkit.Call(t, source, "block_task", a)
	testkit.Call(t, source, "update_task_status", a)
	testkit.Call(t, source, "complete_task", a)
	testkit.Call(t, source, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "Decision", Kind: "DECISION", Content: "Result", SourceTaskID: new(int64(1))})
	snap := struct {
		Format string
		Tables map[string][]storage.Row
	}{Format: "tracker-h2-v1", Tables: map[string][]storage.Row{}}
	_, err := storage.Transact(t.Context(), source, func(q storage.Tx) any {
		for _, spec := range strings.Split(strings.TrimSpace(migration.Columns), "\n") {
			table, names, _ := strings.Cut(spec, " ")
			items := []storage.Row{}
			for _, r := range q.Rows("SELECT " + names + " FROM " + table) {
				v := storage.Row{}
				for _, k := range strings.Split(names, ",") {
					v[k] = r[storage.ColumnName(k)]
				}
				items = append(items, v)
			}
			snap.Tables[table] = items
		}
		return nil
	})
	testkit.Must(t, err)
	data, err := json.Marshal(snap)
	testkit.Must(t, err)
	target := testkit.Fresh(t)
	_, err = schema.Import(target, bytes.NewReader(data))
	testkit.Must(t, err)
	testkit.Count(t, target, "SELECT count(*) FROM task_completion_verification v JOIN task_completion_evidence e ON e.id=v.evidence_id JOIN project_knowledge k ON e.task_id=k.source_task_id WHERE v.result='PASSED' AND k.kind='DECISION'", 1)
	testkit.Count(t, target, "SELECT count(*) FROM task_block_dependency WHERE blocking_task_id=2", 1)
	if _, err = schema.Import(target, bytes.NewReader(data)); err == nil {
		t.Fatal("second import accepted")
	}
	broken := testkit.Fresh(t)
	snap.Tables["task_log"][0]["task_id"] = 999
	data, err = json.Marshal(snap)
	testkit.Must(t, err)
	if _, err = schema.Import(broken, bytes.NewReader(data)); err == nil {
		t.Fatal("orphan imported")
	}
	testkit.Count(t, broken, "SELECT count(*) FROM project", 0)
}
