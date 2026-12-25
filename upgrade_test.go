package main

import (
	"database/sql"
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestUpgradeAndCreationReceipts(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v1.sqlite")
	old, e := sql.Open("sqlite", path)
	must(t, e)
	_, e = old.Exec(schema)
	must(t, e)
	_, e = old.Exec("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(7,'A','a','','')")
	must(t, e)
	must(t, old.Close())
	db := database(t, path)
	a := args{ProjectID: 7, RequestID: "fixed", Tasks: []taskInput{{Title: "intentional"}}}
	first, _ := json.Marshal(cmd(t, db, "create_tasks", a))
	must(t, db.Close())
	db = database(t, path)
	again, _ := json.Marshal(cmd(t, db, "create_tasks", a))
	want(t, string(first), string(again))
	a.Tasks[0].Title = "other"
	rejects(t, db, "create_tasks", a, "request_id")
	a.Tasks[0].Title = "intentional"
	a.RequestID = "copy"
	cmd(t, db, "create_tasks", a)
	count(t, db, "SELECT count(*) FROM task WHERE project_id=7", 2)
	count(t, db, "PRAGMA user_version", len(upgrades))
	must(t, verifyDB(db))
}

func TestReplayProjectDraftAndReminder(t *testing.T) {
	for _, test := range []struct {
		op      string
		request args
		table   string
	}{
		{"create_project", args{RequestID: "project", Name: "Test"}, "project"},
		{"submit_knowledge_draft", args{RequestID: "draft", ProjectID: 1, Kind: "CONVENTION", Title: "Review", Content: "Check the sample"}, "project_knowledge"},
		{"save_rule", args{RequestID: "reminder", ProjectID: 1, Enabled: true, Rule: &ruleSpec{Title: "Review", Board: true, Frequency: "once", Timezone: "UTC", FirstAt: "2099-01-01T12:00"}}, "rule"},
	} {
		t.Run(test.op, func(t *testing.T) {
			db := fresh(t)
			if test.op != "create_project" {
				cmd(t, db, "create_project", args{Name: "Test"})
			}
			first := cmd(t, db, test.op, test.request)
			second := cmd(t, db, test.op, test.request)
			want(t, encode(first), encode(second))
			want(t, encode(first["id"]), "1")
			count(t, db, "SELECT count(*) FROM "+test.table, 1)
		})
	}
}

func TestFailedUpgradePreservesOriginalSchema(t *testing.T) {
	path := filepath.Join(t.TempDir(), "failed.sqlite")
	old, err := sql.Open("sqlite", path)
	must(t, err)
	defer old.Close()
	_, err = old.Exec(schema)
	must(t, err)
	// A malformed rule causes the channel migration to fail after earlier
	// schema changes have already run inside the upgrade transaction.
	_, err = old.Exec(`INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Test','test','','');
	INSERT INTO rule(project_id,title,spec,enabled) VALUES(1,'Review','invalid',1);`)
	must(t, err)
	if err = upgrade(old, 1); err == nil {
		t.Fatal("expected the malformed rule to abort the upgrade")
	}
	count(t, old, "PRAGMA user_version", 1)
	count(t, old, "SELECT count(*) FROM sqlite_master WHERE name IN ('creation','channel')", 0)
	count(t, old, "SELECT count(*) FROM rule WHERE spec='invalid'", 1)
	count(t, old, "SELECT count(*) FROM pragma_table_info('project') WHERE name='defaults'", 0)
}
