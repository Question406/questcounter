package tasks

import (
	"github.com/Question406/questcounter/internal/storage"
)

func value(s *string) string {
	if s != nil {
		return *s
	}
	return ""
}

// CheckClaim tests a credential without putting it in any read response.
func (q Board) CheckClaim(id int64, token string) bool {
	return q.Number("SELECT count(*) FROM task WHERE id=? AND claim_hash=?", id, storage.Fingerprint(token)) == 1
}
