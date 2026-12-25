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
