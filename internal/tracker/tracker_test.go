package tracker

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func want[T comparable](t *testing.T, got, expected T) {
	t.Helper()
	if got != expected {
		t.Fatalf("got %v want %v", got, expected)
	}
}

func database(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, e := Database.Open(path, true)
	must(t, e)
	t.Cleanup(func() { db.Close() })
	return db
}

func fresh(t *testing.T) *sql.DB { return database(t, filepath.Join(t.TempDir(), "test.sqlite")) }
func cmd(t *testing.T, db *sql.DB, op string, a command.Input, policy ...Policy) storage.Row {
	t.Helper()
	v, e := transaction(db, func(q query) any {
		if len(policy) > 0 {
			q.policy = policy[0]
		}
		q.policy.LocalHooks = true
		return q.command(op, a)
	})
	must(t, e)
	return v.(storage.Row)
}

func rejects(t *testing.T, db *sql.DB, op string, a command.Input, code string, policy ...Policy) {
	t.Helper()
	_, e := transaction(db, func(q query) any {
		if len(policy) > 0 {
			q.policy = policy[0]
		}
		q.policy.LocalHooks = true
		return q.command(op, a)
	})
	var f validation.Error
	if !errors.As(e, &f) || f.Code != code {
		t.Fatalf("%s: got %v, want %s", op, e, code)
	}
}

func count(t *testing.T, db *sql.DB, s string, expected int) {
	t.Helper()
	var n int
	must(t, db.QueryRow(s).Scan(&n))
	want(t, n, expected)
}

func i(v int64) *int64     { return &v }
func str(v string) *string { return &v }
func TestWorkflow(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: " A "})
	rejects(t, db, "create_project", command.Input{Name: "a"}, "duplicate")
	rejects(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "a", DependsOnIndexes: []int{2}}, {Title: "b", DependsOnIndexes: []int{1}}}}, "cycle")
	count(t, db, "SELECT count(*) FROM task", 0)
	cmd(t, db, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "a"}, {Title: "b", DependsOnIndexes: []int{1}}, {Title: "c"}}})
	move := command.Input{ProjectID: 1, TaskID: 3, Version: i(1), BoardVersion: i(2), BeforeID: i(1), Status: "TODO"}
	cmd(t, db, "move_task", move)
	count(t, db, "SELECT count(*) FROM task WHERE id=3 AND sort_order=3 AND position=0", 1)
	rejects(t, db, "move_task", move, "conflict")
	move.TaskID = 1
	rejects(t, db, "move_task", move, "conflict")
	move.BoardVersion = i(3)
	move.BeforeID = nil
	move.Status = "DONE"
	rejects(t, db, "move_task", move, "transition")
	move.TaskID = 2
	move.Status = "IN_PROGRESS"
	move.Assignee = str("tester")
	rejects(t, db, "move_task", move, "dependency")
	claim := cmd(t, db, "claim_next_task", command.Input{ProjectName: "a", Category: str("OTHER"), Assignee: str("A")})
	want(t, claim.Num("id"), int64(1))
	rejects(t, db, "update_task_details", command.Input{TaskID: 1, Title: "change", ExpectedVersion: i(2)}, "locked")
	a := command.Input{TaskID: 1, ClaimToken: "wrong"}
	rejects(t, db, "complete_task", a, "claim")
	a.ClaimToken = claim.Str("claimToken")
	rejects(t, db, "complete_task", a, "evidence")
	rejects(t, db, "block_task", a, "reason")
	a.Detail = "waiting for review"
	a.BlockingTaskIDs = []int64{3}
	cmd(t, db, "block_task", a)
	a.Status = "IN_PROGRESS"
	cmd(t, db, "update_task_status", a)
	a.Summary = "results"
	a.VerificationResults = []command.Verification{{Name: "test", Result: "FAILED"}}
	cmd(t, db, "report_implementation", a)
	rejects(t, db, "complete_task", a, "evidence")
	count(t, db, "SELECT count(*) FROM task_completion_evidence", 1)
	a.VerificationResults[0].Result = "PASSED"
	cmd(t, db, "complete_task", a)
	count(t, db, "SELECT count(*) FROM task_block_event WHERE cleared_at IS NOT NULL", 1)
	count(t, db, "SELECT count(*) FROM task_completion_evidence WHERE stage='completion'", 1)
	cmd(t, db, "claim_task", command.Input{TaskID: 2, ExpectedVersion: i(1), Assignee: str("S")})
	rejects(t, db, "update_task_status", command.Input{TaskID: 1, Status: "IN_PROGRESS", Assignee: str("S")}, "dependency")
	cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "项目进展 · 2027-02-01", Kind: "CONVENTION", Content: "draft", SourceTaskID: i(1)})
	review := command.Input{ProjectName: "A", KnowledgeID: 1, Status: "ACTIVE", ExpectedRevision: 1}
	cmd(t, db, "review_knowledge", review)
	rejects(t, db, "review_knowledge", review, "conflict")
	cmd(t, db, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "项目进展 · 2027-02-02", Kind: "CONVENTION", Content: "unpublished"})
	out, err := transaction(db, func(q query) any { return q.projects()[0]["latest"] })
	must(t, err)
	want(t, out.(storage.Row).Str("content"), "draft")
}

func TestSimultaneousWriters(t *testing.T) {
	db := fresh(t)
	cmd(t, db, "create_project", command.Input{Name: "same"})
	errs := make(chan error, 2)
	for _, name := range []string{"left", "right"} {
		go func() {
			_, e := transaction(db, func(q query) any {
				return q.command("update_project", command.Input{ProjectID: 1, Version: i(1), Name: name})
			})
			errs <- e
		}()
	}
	ok := 0
	for range 2 {
		if e := <-errs; e == nil {
			ok++
		} else {
			want(t, e.Error(), "conflict")
		}
	}
	want(t, ok, 1)
}

func ts(s string) int64 {
	v, e := time.Parse(time.RFC3339, s)
	if e != nil {
		panic(e)
	}
	return v.Unix()
}

func TestImportRoundTrip(t *testing.T) {
	source := fresh(t)
	cmd(t, source, "create_project", command.Input{Name: "synthetic"})
	cmd(t, source, "create_tasks", command.Input{ProjectID: 1, Tasks: []command.Task{{Title: "before"}, {Title: "after", DependsOnIndexes: []int{1}}}})
	claim := cmd(t, source, "claim_task", command.Input{TaskID: 1, Version: i(1), Assignee: str("tester")})
	a := command.Input{TaskID: 1, ClaimToken: claim.Str("claimToken"), Detail: "review", BlockingTaskIDs: []int64{2}, Status: "IN_PROGRESS", Summary: "summary", CommitRef: "example", VerificationResults: []command.Verification{{Name: "smoke", Result: "PASSED"}}}
	cmd(t, source, "block_task", a)
	cmd(t, source, "update_task_status", a)
	cmd(t, source, "complete_task", a)
	cmd(t, source, "submit_knowledge_draft", command.Input{ProjectID: 1, Title: "Decision", Kind: "DECISION", Content: "Result", SourceTaskID: i(1)})
	snap := snapshot{Format: "tracker-h2-v1", Tables: map[string][]storage.Row{}}
	_, err := transaction(source, func(q query) any {
		for _, spec := range strings.Split(strings.TrimSpace(columns), "\n") {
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
	must(t, err)
	data, err := json.Marshal(snap)
	must(t, err)
	target := fresh(t)
	_, err = Import(target, bytes.NewReader(data))
	must(t, err)
	count(t, target, "SELECT count(*) FROM task_completion_verification v JOIN task_completion_evidence e ON e.id=v.evidence_id JOIN project_knowledge k ON e.task_id=k.source_task_id WHERE v.result='PASSED' AND k.kind='DECISION'", 1)
	count(t, target, "SELECT count(*) FROM task_block_dependency WHERE blocking_task_id=2", 1)
	if _, err = Import(target, bytes.NewReader(data)); err == nil {
		t.Fatal("second import accepted")
	}
	broken := fresh(t)
	snap.Tables["task_log"][0]["task_id"] = 999
	data, err = json.Marshal(snap)
	must(t, err)
	if _, err = Import(broken, bytes.NewReader(data)); err == nil {
		t.Fatal("orphan imported")
	}
	count(t, broken, "SELECT count(*) FROM project", 0)
}
