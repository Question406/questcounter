package tracker

import (
	"encoding/json"
	"slices"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func creationKey(op string, a command.Input) string {
	b, err := json.Marshal(a)
	storage.Must(err)
	return storage.Fingerprint(op + string(b))
}

// Before optional assignees, omitted names and explicit blanks both encoded
// as empty strings. Compare that encoding only when replaying a prior request.
func legacyTaskKey(a command.Input) string {
	a.Tasks = slices.Clone(a.Tasks)
	for i := range a.Tasks {
		if a.Tasks[i].Assignee == nil {
			a.Tasks[i].Assignee = new(string)
		}
	}
	return creationKey("create_tasks", a)
}

// Store only creation receipts. Never cache requests, claim credentials or
// webhook addresses. Content alone is not an identity: intentional copies work.
func (q boardTx) command(op string, a command.Input) storage.Row {
	if a.RequestID == "" {
		return q.execute(op, a)
	}
	creating := op == "save_experiment" && a.ExperimentID == 0 ||
		op == "save_resource" && a.ResourceID == 0 ||
		op == "save_rule" && a.RuleID == 0 ||
		slices.Contains([]string{"quick_add", "create_project", "create_tasks", "submit_knowledge_draft"}, op)
	validation.Require(len(a.RequestID) <= 100 && creating, 422, "request_id")
	key := creationKey(op, a)
	if op == "create_tasks" {
		// Distinguish explicit blanks from omissions in new receipts only.
		key = "v2:" + key
	}
	if prior := q.Rows("SELECT * FROM creation WHERE request_id=?", a.RequestID); len(prior) > 0 {
		stored := prior[0].Str("fingerprint")
		validation.Require(stored == key || op == "create_tasks" && stored == legacyTaskKey(a), 409, "request_id")
		var out storage.Row
		storage.Must(json.Unmarshal([]byte(prior[0].Str("result")), &out))
		return out
	}
	out := q.execute(op, a)
	receipt := storage.Row{}
	for _, k := range []string{"id", "ids", "nextAt", "ruleId", "revision", "version"} {
		if v, ok := out[k]; ok {
			receipt[k] = v
		}
	}
	raw, e := json.Marshal(receipt)
	storage.Must(e)
	q.Run("INSERT INTO creation VALUES(?,?,?)", a.RequestID, key, string(raw))
	return receipt
}
