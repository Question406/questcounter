package cli

import (
	"encoding/json"
	"testing"
)

func TestClaimCleanupRespectsBoardAndTask(t *testing.T) {
	dir := t.TempDir()
	one := newClaims(dir, "https://a.example.org")
	two := newClaims(dir, "https://b.example.org")
	request := []byte(`{"taskId":2}`)
	token := func(store claimStore) string {
		t.Helper()
		raw, err := store.prepare(request)
		must(t, err)
		var params struct{ ClaimToken string }
		must(t, json.Unmarshal(raw, &params))
		return params.ClaimToken
	}
	want(t, token(one), "")
	want(t, token(two), "")
	must(t, one.printResult([]byte(`{"taskId":2,"claimToken":"first"}`)))
	must(t, two.printResult([]byte(`{"taskId":2,"claimToken":"second"}`)))
	must(t, one.printResult([]byte(`{"taskId":3,"status":"DONE"}`)))
	must(t, one.printResult([]byte(`{"taskId":2,"status":"BLOCKED"}`)))
	want(t, token(one), "first")
	must(t, one.printResult([]byte(`{"taskId":2,"status":"DONE"}`)))
	want(t, token(one), "")
	want(t, token(two), "second")
	must(t, two.printResult([]byte(`{"taskId":2,"status":"TODO"}`)))
	want(t, token(two), "")
}
