package cli

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
)

// A task ID can recur on different servers. Scope the credential cache by URL.
type claimStore string

func newClaims(dir, base string) claimStore {
	return claimStore(filepath.Join(dir, "claims", fmt.Sprintf("%x", sha256.Sum256([]byte(base)))[:16]))
}

func (claims claimStore) prepare(body []byte) ([]byte, error) {
	var params map[string]json.RawMessage
	if err := json.Unmarshal(body, &params); err != nil || params == nil {
		return nil, errors.New("expected JSON object")
	}
	var id int64
	if json.Unmarshal(params["taskId"], &id) == nil && id > 0 && params["claimToken"] == nil {
		if raw, e := os.ReadFile(filepath.Join(string(claims), strconv.FormatInt(id, 10))); e == nil {
			params["claimToken"], _ = json.Marshal(string(raw))
		}
	}
	if err := os.MkdirAll(string(claims), 0700); err != nil {
		return nil, err
	}
	return json.Marshal(params)
}

func (claims claimStore) printResult(data []byte) error {
	var out map[string]json.RawMessage
	if err := json.Unmarshal(data, &out); err != nil {
		return err
	}
	var id int64
	var claim, status string
	if json.Unmarshal(out["taskId"], &id) == nil {
		file := filepath.Join(string(claims), strconv.FormatInt(id, 10))
		if json.Unmarshal(out["claimToken"], &claim) == nil {
			if err := os.WriteFile(file, []byte(claim), 0600); err != nil {
				return err
			}
			delete(out, "claimToken")
		}
		if json.Unmarshal(out["status"], &status) == nil && (status == "DONE" || status == "TODO") {
			removeLocalFile("completed claim", file)
		}
	}
	return printJSON(out)
}
