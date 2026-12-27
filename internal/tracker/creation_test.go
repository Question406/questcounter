package tracker

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
)

func TestReplayProjectDraftAndReminder(t *testing.T) {
	for _, test := range []struct {
		op      string
		request command.Input
		table   string
	}{
		{"create_project", command.Input{RequestID: "project", Name: "Test"}, "project"},
		{"submit_knowledge_draft", command.Input{RequestID: "draft", ProjectID: 1, Kind: "CONVENTION", Title: "Review", Content: "Check the sample"}, "project_knowledge"},
		{"save_rule", command.Input{RequestID: "reminder", ProjectID: 1, Enabled: true, Rule: &schedule.Spec{Title: "Review", Board: true, Frequency: "once", Timezone: "UTC", FirstAt: "2099-01-01T12:00"}}, "rule"},
	} {
		t.Run(test.op, func(t *testing.T) {
			db := fresh(t)
			if test.op != "create_project" {
				cmd(t, db, "create_project", command.Input{Name: "Test"})
			}
			first := cmd(t, db, test.op, test.request)
			second := cmd(t, db, test.op, test.request)
			want(t, storage.JSON(first), storage.JSON(second))
			want(t, storage.JSON(first["id"]), "1")
			count(t, db, "SELECT count(*) FROM "+test.table, 1)
		})
	}
}
