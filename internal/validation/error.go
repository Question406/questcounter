// Package validation supplies the shared error codes for board transactions.
package validation

// Error describes a rejected request using a stable, localizable code.
type Error struct {
	Status int
	Code   string
}

// Error returns the machine-readable code used by clients.
func (e Error) Error() string { return e.Code }

// Require aborts the current transaction if a precondition fails.
func Require(ok bool, status int, code string) {
	if !ok {
		panic(Error{Status: status, Code: code})
	}
}
