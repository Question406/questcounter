// Package research manages experiment revisions and project references.
package research

import (
	"encoding/json"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// SaveExperiment stores a run and keeps the previous observations on edits.
func SaveExperiment(q storage.Tx, pid int64, op string, a command.Input) storage.Row {
	id := a.ExperimentID
	if id != 0 || op == "archive_experiment" {
		old := q.One("SELECT * FROM experiment WHERE project_id=? AND id=?", pid, id)
		validation.Version(a.Version, old.Num("version"))
		if op == "archive_experiment" {
			validation.Require(a.Archived != (old.Num("archived") == 1), 409, "conflict")
			q.Run("UPDATE experiment SET archived=?,version=version+1 WHERE id=?", a.Archived, id)
			return storage.Row{"id": id, "version": old.Num("version") + 1}
		}
		validation.Require(old.Num("archived") == 0, 409, "archived")
		// Retain the exact previous observation when a plan gains results or is corrected.
		q.Run("INSERT INTO experiment_revision VALUES(?,?,?)", id, old["version"], storage.JSON(old))
	}
	validation.Require(a.Experiment != nil, 422, "invalid_text")
	x := *a.Experiment
	if a.SourceTaskID != nil {
		q.One("SELECT id FROM task WHERE project_id=? AND id=?", pid, *a.SourceTaskID)
	}
	title := validation.Text(a.Title, 200)
	validation.Require(validation.Date(x.Day) != "", 422, "date")
	x.Hypothesis = validation.Text(x.Hypothesis, 8000)
	for _, v := range []*string{&x.Configuration, &x.Baseline, &x.Metrics, &x.Criteria, &x.Results, &x.GPU, &x.Conclusion, &x.NextStep} {
		*v = strings.TrimSpace(*v)
		validation.Require(len([]rune(*v)) <= 16000, 422, "invalid_text")
	}
	validation.Require(x.GPUHours == nil || *x.GPUHours >= 0 && *x.GPUHours <= 1e9, 422, "gpuRange")
	if x.Wandb != "" {
		x.Wandb = reference(x.Wandb, false)
	}
	fields := []any{a.SourceTaskID, title, x.Day, x.Hypothesis, x.Configuration, x.Baseline, x.Metrics, x.Criteria, x.Results, x.GPU, x.GPUHours, x.Wandb, x.Conclusion, x.NextStep, storage.Now()}
	if id == 0 {
		id = q.Run(`INSERT INTO experiment(source_task_id,title,day,hypothesis,configuration,baseline,metrics,criteria,results,gpu,gpu_hours,wandb,conclusion,next_step,updated_at,project_id)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, append(fields, pid)...)
	} else {
		q.Run(`UPDATE experiment SET source_task_id=?,title=?,day=?,hypothesis=?,configuration=?,baseline=?,metrics=?,criteria=?,results=?,gpu=?,gpu_hours=?,wandb=?,conclusion=?,next_step=?,updated_at=?,version=version+1 WHERE id=?`, append(fields, id)...)
	}
	return q.One("SELECT id,version FROM experiment WHERE id=?", id)
}

// Experiments lists active runs first, then archived runs, newest first in each group.
func Experiments(q storage.Tx, pid int64) []storage.Row {
	return q.Rows("SELECT * FROM experiment WHERE project_id=? ORDER BY archived,day DESC,id DESC", pid)
}

// Revisions returns the current experiment followed by its earlier versions.
func Revisions(q storage.Tx, pid, id int64) []storage.Row {
	result := []storage.Row{q.One("SELECT * FROM experiment WHERE project_id=? AND id=?", pid, id)}
	for _, r := range q.Rows("SELECT record FROM experiment_revision WHERE experiment_id=? ORDER BY version DESC", id) {
		var rec storage.Row
		storage.Must(json.Unmarshal([]byte(r.Str("record")), &rec))
		result = append(result, rec)
	}
	return result
}
