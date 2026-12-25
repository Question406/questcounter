package main

import "encoding/json"

// Store only creation receipts. Never cache requests, claim credentials or
// webhook addresses. Content alone is not an identity: intentional copies work.
func (q query) command(op string, a args, local bool) row {
	if a.RequestID == "" {
		return q.execute(op, a, local)
	}
	require(len(a.RequestID) <= 100 && (op == "create_project" || op == "create_tasks" || op == "submit_knowledge_draft" || op == "save_rule" && a.RuleID == 0), 422, "request_id")
	b, err := json.Marshal(a)
	check(err)
	key := hash(op + string(b))
	if prior := q.rows("SELECT * FROM creation WHERE request_id=?", a.RequestID); len(prior) > 0 {
		require(prior[0]["fingerprint"] == key, 409, "request_id")
		var out row
		check(json.Unmarshal([]byte(prior[0].str("result")), &out))
		return out
	}
	out := q.execute(op, a, local)
	receipt := row{}
	for _, k := range []string{"id", "ids", "nextAt", "revision", "version"} {
		if v, ok := out[k]; ok {
			receipt[k] = v
		}
	}
	raw, e := json.Marshal(receipt)
	check(e)
	q.exec("INSERT INTO creation VALUES(?,?,?)", a.RequestID, key, string(raw))
	return receipt
}
