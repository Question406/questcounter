package tracker

import (
	"encoding/json"
	"strings"
)

func installExperiments(q query) {
	q.exec(`CREATE TABLE experiment (
 id INTEGER PRIMARY KEY,project_id INTEGER NOT NULL REFERENCES project,source_task_id INTEGER REFERENCES task,
 title TEXT NOT NULL,day TEXT NOT NULL,hypothesis TEXT NOT NULL,configuration TEXT NOT NULL,
 baseline TEXT NOT NULL,metrics TEXT NOT NULL,criteria TEXT NOT NULL,results TEXT NOT NULL,
 gpu TEXT NOT NULL,gpu_hours REAL,wandb TEXT NOT NULL,conclusion TEXT NOT NULL,next_step TEXT NOT NULL,
 archived INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);
 CREATE INDEX experiment_dates ON experiment(project_id,archived,day,id);
 CREATE TABLE experiment_revision (
 experiment_id INTEGER NOT NULL REFERENCES experiment,version INTEGER NOT NULL,record TEXT NOT NULL,
 PRIMARY KEY(experiment_id,version));`)
}

type experimentInput struct {
	Day, Hypothesis, Configuration, Baseline, Metrics, Criteria, Results, GPU, Wandb, Conclusion, NextStep string
	GPUHours                                                                                               *float64
}

func (q query) saveExperiment(pid int64, op string, a args) row {
	id := a.ExperimentID
	if id != 0 || op == "archive_experiment" {
		old := q.one("SELECT * FROM experiment WHERE project_id=? AND id=?", pid, id)
		version(a.Version, old.num("version"))
		if op == "archive_experiment" {
			require(a.Archived != (old.num("archived") == 1), 409, "conflict")
			q.exec("UPDATE experiment SET archived=?,version=version+1 WHERE id=?", a.Archived, id)
			return row{"id": id, "version": old.num("version") + 1}
		}
		require(old.num("archived") == 0, 409, "archived")
		// Retain the exact previous observation when a plan gains results or is corrected.
		q.exec("INSERT INTO experiment_revision VALUES(?,?,?)", id, old["version"], encode(old))
	}
	require(a.Experiment != nil, 422, "invalid_text")
	x := *a.Experiment
	if a.SourceTaskID != nil {
		q.one("SELECT id FROM task WHERE project_id=? AND id=?", pid, *a.SourceTaskID)
	}
	title := text(a.Title, 200)
	require(date(x.Day) != "", 422, "date")
	x.Hypothesis = text(x.Hypothesis, 8000)
	for _, v := range []*string{&x.Configuration, &x.Baseline, &x.Metrics, &x.Criteria, &x.Results, &x.GPU, &x.Conclusion, &x.NextStep} {
		*v = strings.TrimSpace(*v)
		require(len([]rune(*v)) <= 16000, 422, "invalid_text")
	}
	require(x.GPUHours == nil || *x.GPUHours >= 0 && *x.GPUHours <= 1e9, 422, "gpuRange")
	if x.Wandb != "" {
		x.Wandb = reference(x.Wandb, false)
	}
	fields := []any{a.SourceTaskID, title, x.Day, x.Hypothesis, x.Configuration, x.Baseline, x.Metrics, x.Criteria, x.Results, x.GPU, x.GPUHours, x.Wandb, x.Conclusion, x.NextStep, now()}
	if id == 0 {
		id = q.exec(`INSERT INTO experiment(source_task_id,title,day,hypothesis,configuration,baseline,metrics,criteria,results,gpu,gpu_hours,wandb,conclusion,next_step,updated_at,project_id)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, append(fields, pid)...)
	} else {
		q.exec(`UPDATE experiment SET source_task_id=?,title=?,day=?,hypothesis=?,configuration=?,baseline=?,metrics=?,criteria=?,results=?,gpu=?,gpu_hours=?,wandb=?,conclusion=?,next_step=?,updated_at=?,version=version+1 WHERE id=?`, append(fields, id)...)
	}
	return q.one("SELECT id,version FROM experiment WHERE id=?", id)
}

func (q query) experiments(pid int64) []row {
	return q.rows("SELECT * FROM experiment WHERE project_id=? ORDER BY archived,day DESC,id DESC", pid)
}
func (q query) revisions(pid, id int64) []row {
	result := []row{q.one("SELECT * FROM experiment WHERE project_id=? AND id=?", pid, id)}
	for _, r := range q.rows("SELECT record FROM experiment_revision WHERE experiment_id=? ORDER BY version DESC", id) {
		var rec row
		check(json.Unmarshal([]byte(r.str("record")), &rec))
		result = append(result, rec)
	}
	return result
}
