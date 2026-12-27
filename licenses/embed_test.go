package licenses

import (
	"bytes"
	"os"
	"testing"
)

func TestEmbeddedProjectLicense(t *testing.T) {
	canonical, err := os.ReadFile("../LICENSE")
	if err != nil {
		t.Fatal(err)
	}
	embedded, err := Files.ReadFile("LICENSE-QuestCounter")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(canonical, embedded) {
		t.Fatal("refresh the embedded license from LICENSE using scripts/notices.py")
	}
}
