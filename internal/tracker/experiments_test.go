package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
)

func TestExperimentVersions(t *testing.T) {
	db := fresh(t)
	for _, name := range []string{"Field", "Study"} {
		p := cmd(t, db, "create_project", command.Input{Name: name})
		cmd(t, db, "create_tasks", command.Input{ProjectID: p.Num("id"), Tasks: []command.Task{{Title: name}}})
	}
	hours := 2.5
	x := command.Experiment{Day: "2027-01-03", Hypothesis: "Faster", Baseline: "Control", GPUHours: &hours}
	a := command.Input{ProjectID: 1, Title: "Latency", SourceTaskID: i(2), Experiment: &x, RequestID: "latency"}
	rejects(t, db, "save_experiment", a, "not_found")
	a.SourceTaskID = i(1)
	cmd(t, db, "save_experiment", a)
	cmd(t, db, "save_experiment", a)
	count(t, db, "SELECT count(*) FROM experiment WHERE gpu_hours=2.5", 1)
	a.RequestID = ""
	a.ExperimentID = 1
	a.ExpectedVersion = i(1)
	hours = -1
	rejects(t, db, "save_experiment", a, "gpuRange")
	hours = 3
	x.Wandb = "javascript:alert(1)"
	rejects(t, db, "save_experiment", a, "badReference")
	x.Wandb = "https://example.org/run"
	x.Results = "50ms"
	cmd(t, db, "save_experiment", a)
	rejects(t, db, "save_experiment", a, "conflict")
	_, err := transaction(db, func(q query) any {
		r := q.revisions(1, 1)
		want(t, len(r), 2)
		want(t, r[1].Str("results"), "")
		want(t, r[0].Str("results"), "50ms")
		return nil
	})
	must(t, err)
	a.ExpectedVersion = i(2)
	a.Archived = true
	cmd(t, db, "archive_experiment", a)
	a.ExpectedVersion = i(3)
	rejects(t, db, "save_experiment", a, "archived")
	a.Archived = false
	cmd(t, db, "archive_experiment", a)
	cmd(t, db, "project_state", command.Input{ProjectID: 1, Version: i(1), Status: "ARCHIVED"})
	rejects(t, db, "save_experiment", a, "archived")
}
