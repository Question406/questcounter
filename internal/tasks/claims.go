package tasks

import (
	"crypto/sha256"
	"fmt"
)

func value(s *string) string {
	if s != nil {
		return *s
	}
	return ""
}

func claimHash(token string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(token))) }

// CheckClaim tests a credential without putting it in any read response.
func (q Board) CheckClaim(id int64, token string) bool {
	return q.Number("SELECT count(*) FROM task WHERE id=? AND claim_hash=?", id, claimHash(token)) == 1
}
