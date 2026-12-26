package tracker

import (
	"encoding/json"
	"slices"
)

func creationKey(op string, a args) string {
	b, err := json.Marshal(a)
	check(err)
	return hash(op + string(b))
}

// Before optional assignees, omitted names and explicit blanks both encoded
// as empty strings. Compare that encoding only when replaying a prior request.
func legacyTaskKey(a args) string {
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
func (q query) command(op string, a args, local bool) row {
	if a.RequestID == "" {
		return q.execute(op, a, local)
	}
	creating := op == "save_experiment" && a.ExperimentID == 0 ||
		op == "save_resource" && a.ResourceID == 0 ||
		op == "save_rule" && a.RuleID == 0 ||
		slices.Contains([]string{"quick_add", "create_project", "create_tasks", "submit_knowledge_draft"}, op)
	require(len(a.RequestID) <= 100 && creating, 422, "request_id")
	key := creationKey(op, a)
	if op == "create_tasks" {
		// Distinguish explicit blanks from omissions in new receipts only.
		key = "v2:" + key
	}
	if prior := q.rows("SELECT * FROM creation WHERE request_id=?", a.RequestID); len(prior) > 0 {
		stored := prior[0].str("fingerprint")
		require(stored == key || op == "create_tasks" && stored == legacyTaskKey(a), 409, "request_id")
		var out row
		check(json.Unmarshal([]byte(prior[0].str("result")), &out))
		return out
	}
	out := q.execute(op, a, local)
	receipt := row{}
	for _, k := range []string{"id", "ids", "nextAt", "ruleId", "revision", "version"} {
		if v, ok := out[k]; ok {
			receipt[k] = v
		}
	}
	raw, e := json.Marshal(receipt)
	check(e)
	q.exec("INSERT INTO creation VALUES(?,?,?)", a.RequestID, key, string(raw))
	return receipt
}
