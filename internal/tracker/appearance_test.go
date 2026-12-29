package tracker_test

import (
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/testkit"
)

func TestProjectAppearance(t *testing.T) {
	db := testkit.Fresh(t)
	p := testkit.Call(t, db, "create_project", command.Input{Name: "Lab", Icon: new("dna"), Color: new("#Ab83F1")})
	testkit.Want(t, p.Str("icon"), "dna")
	testkit.Want(t, p.Str("color"), "#ab83f1")
	edit := command.Input{ProjectID: 1, Version: new(int64(1)), Name: "Renamed"}
	p = testkit.Call(t, db, "update_project", edit)
	testkit.Want(t, p.Str("icon"), "dna")
	testkit.Want(t, p.Str("color"), "#ab83f1")
	edit.Icon = new("star")
	testkit.Rejects(t, db, "update_project", edit, "conflict")
	edit.Version = new(int64(2))
	edit.Icon = new("")
	p = testkit.Call(t, db, "update_project", edit)
	testkit.Want(t, p.Str("icon"), "")
	testkit.Want(t, p.Str("color"), "#ab83f1")
	edit.Version = new(int64(3))
	edit.Color, edit.Icon = new(""), new("bot")
	ticket := testkit.Tracked(t, db, "update_project", edit)
	testkit.Count(t, db, "SELECT count(*) FROM project WHERE icon='bot' AND color=''", 1)
	testkit.Reverse(t, db, ticket, "browser", "")
	testkit.Count(t, db, "SELECT count(*) FROM project WHERE icon='' AND color='#ab83f1' AND version=5", 1)
}

func TestProjectAppearanceValidation(t *testing.T) {
	db := testkit.Fresh(t)
	for _, id := range []string{"not-an-icon", "__proto__", "<svg>"} {
		testkit.Rejects(t, db, "create_project", command.Input{Name: "Test", Icon: &id}, "invalidProjectIcon")
	}
	for _, color := range []string{"red", "#abcd", "#eeeeee;", "url(test)", "#ff00qq"} {
		testkit.Rejects(t, db, "create_project", command.Input{Name: "Test", Color: &color}, "invalidProjectColor")
	}
	testkit.Count(t, db, "SELECT count(*) FROM project", 0)
}
