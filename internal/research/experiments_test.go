package research_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestExperimentVersions(t *testing.T) {
	db := testkit.Fresh(t)
	for _, name := range []string{"Field", "Study"} {
		p := testkit.Call(t, db, "create_project", command.Input{Name: name})
		testkit.Call(t, db, "create_tasks", command.Input{ProjectID: p.Num("id"), Tasks: []command.Task{{Title: name}}})
	}
	hours := 2.5
	x := command.Experiment{Day: "2027-01-03", Hypothesis: "Faster", Baseline: "Control", GPUHours: &hours}
	a := command.Input{ProjectID: 1, Title: "Latency", SourceTaskID: new(int64(2)), Experiment: &x, RequestID: "latency"}
	testkit.Rejects(t, db, "save_experiment", a, "not_found")
	a.SourceTaskID = new(int64(1))
	testkit.Call(t, db, "save_experiment", a)
	testkit.Call(t, db, "save_experiment", a)
	testkit.Count(t, db, "SELECT count(*) FROM experiment WHERE gpu_hours=2.5", 1)
	a.RequestID = ""
	a.ExperimentID = 1
	a.ExpectedVersion = new(int64(1))
	hours = -1
	testkit.Rejects(t, db, "save_experiment", a, "gpuRange")
	hours = 3
	x.Wandb = "javascript:alert(1)"
	testkit.Rejects(t, db, "save_experiment", a, "badReference")
	x.Wandb = "https://example.org/run"
	x.Results = "50ms"
	testkit.Call(t, db, "save_experiment", a)
	testkit.Rejects(t, db, "save_experiment", a, "conflict")
	_, err := storage.Transact(t.Context(), db, func(q storage.Tx) any {
		r := research.Revisions(q, 1, 1)
		testkit.Want(t, len(r), 2)
		testkit.Want(t, r[1].Str("results"), "")
		testkit.Want(t, r[0].Str("results"), "50ms")
		return nil
	})
	testkit.Must(t, err)
	a.ExpectedVersion = new(int64(2))
	a.Archived = true
	testkit.Call(t, db, "archive_experiment", a)
	a.ExpectedVersion = new(int64(3))
	testkit.Rejects(t, db, "save_experiment", a, "archived")
	a.Archived = false
	testkit.Call(t, db, "archive_experiment", a)
	testkit.Call(t, db, "project_state", command.Input{ProjectID: 1, Version: new(int64(1)), Status: "ARCHIVED"})
	testkit.Rejects(t, db, "save_experiment", a, "archived")
}
