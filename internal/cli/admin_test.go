package cli

import "testing"

func TestAdminRequiresLocalAddressAndDistinctCredential(t *testing.T) {
	c := config{adminAddr: "0.0.0.0:8000", adminToken: "long-enough-credential-value"}
	if c.validateAdmin() == nil {
		t.Fatal("external listener")
	}
	c.adminAddr = "127.0.0.1:8000"
	c.token = c.adminToken
	if c.validateAdmin() == nil {
		t.Fatal("shared credentials")
	}
	c.token = ""
	must(t, c.validateAdmin())
	c.adminToken = ""
	if c.validateAdmin() == nil {
		t.Fatal("unprotected metrics")
	}
}
