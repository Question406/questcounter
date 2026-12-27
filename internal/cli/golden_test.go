package cli

import (
	"os"
	"testing"
)

func TestCompletionGolden(t *testing.T) {
	script, err := completion("fish")
	must(t, err)
	golden, err := os.ReadFile("testdata/completion.fish.golden")
	must(t, err)
	if script != string(golden) {
		t.Fatal("review changes to the CLI command and tool catalog")
	}
}
