package tracker

import (
	"database/sql"
	"encoding/json"
	"path/filepath"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
)

var schema = func() string {
	b, err := scripts.ReadFile("schema/001_board.sql")
	if err != nil {
		panic(err)
	}
	return string(b)
}()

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
	a := command.Input{ProjectID: 7, RequestID: "fixed", Tasks: []command.Task{{Title: "intentional"}}}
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
	must(t, storage.Check(db))
}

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

func TestPlanningUpgradeKeepsClaimedTask(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v5.sqlite")
	old, err := sql.Open("sqlite", path)
	must(t, err)
	const token = "original-client"
	_, err = transaction(old, func(q query) any {
		for _, step := range upgrades[:5] {
			step(q)
		}
		q.Run("PRAGMA user_version=5")
		q.Run("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Test','test','','')")
		q.Run(`INSERT INTO task(id,project_id,title,description,status,category,sort_order,position,version,assignee,due,claim_hash,claimed_at,created_at,updated_at)
		VALUES(1,1,'Review','Check results','IN_PROGRESS','TEST',3,4,8,'Kai','2099-01-01',?,'','','')`, hash(token))
		return nil
	})
	must(t, err)
	must(t, old.Close())

	db := database(t, path)
	must(t, storage.Check(db))
	count(t, db, "PRAGMA user_version", len(upgrades))
	count(t, db, "SELECT count(*) FROM task WHERE plan_date='' AND day_pinned=0 AND day_order=0 AND version=8", 1)
	count(t, db, "SELECT count(*) FROM check_item", 0)
	count(t, db, "SELECT count(*) FROM task_alert", 0)
	cmd(t, db, "plan_task", command.Input{TaskID: 1, ExpectedVersion: i(8), PlanDate: "2098-12-28"})
	cmd(t, db, "save_check_item", command.Input{TaskID: 1, ExpectedVersion: i(9), Title: "Read report"})
	count(t, db, `SELECT count(*) FROM task WHERE title='Review' AND description='Check results' AND status='IN_PROGRESS'
	 AND sort_order=3 AND position=4 AND assignee='Kai' AND due='2099-01-01' AND plan_date='2098-12-28'`, 1)
	cmd(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting review"})
	count(t, db, "SELECT count(*) FROM task WHERE id=1 AND status='BLOCKED' AND assignee='Kai'", 1)
}

func TestResearchUpgradePreservesPersonalWorkspace(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v7.sqlite")
	old, err := sql.Open("sqlite", path)
	must(t, err)
	_, err = transaction(old, func(q query) any {
		for _, step := range upgrades[:7] {
			step(q)
		}
		q.Run("PRAGMA user_version=7")
		q.Run(`INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Study','study','2027-01-01','2027-01-01');
  INSERT INTO task(id,project_id,title,status,category,sort_order,position,version,assignee,due,plan_date,day_pinned,day_order,created_at,updated_at)
  VALUES(1,1,'Review','TODO','TEST',1,2,4,'Jo','2099-02-07','2099-02-02',1,3,'','');
  INSERT INTO check_item(task_id,title,checked) VALUES(1,'Check data',1);
  INSERT INTO project_knowledge(project_id,kind,title,content,created_by,created_at,status) VALUES(1,'DECISION','Sampling','Reduce noise','Jo','2027-01-01T03:00:00Z','ACTIVE')`)
		reminders.TaskAlert(q.Tx, 1, 1, "Morgan", "Data quality", command.Input{FirstAt: "2099-02-01T10:00", Timezone: "UTC"})
		return nil
	})
	must(t, err)
	must(t, old.Close())
	db := database(t, path)
	must(t, storage.Check(db))
	count(t, db, "PRAGMA user_version", len(upgrades))
	count(t, db, "SELECT count(*) FROM task WHERE plan_date='2099-02-02' AND day_pinned=1 AND day_order=3 AND due='2099-02-07' AND assignee='Jo' AND version=4", 1)
	count(t, db, "SELECT count(*) FROM check_item WHERE checked=1", 1)
	count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND next_at=unixepoch('2099-02-01 10:00')", 1)
	_, err = transaction(db, func(q query) any {
		want(t, reminders.Followups(q.Tx, 0)[0].Str("person"), "Morgan")
		want(t, reports.Timeline(q.Tx, 1, reports.ViewerZone("UTC"))[0].Str("day"), "2027-01-01")
		want(t, len(research.Experiments(q.Tx, 1)), 0)
		want(t, len(research.Resources(q.Tx, 1)), 0)
		return nil
	})
	must(t, err)
}

func TestUpgradeFromResearchBoard(t *testing.T) {
	path := filepath.Join(t.TempDir(), "research.sqlite")
	old, err := sql.Open("sqlite", path)
	must(t, err)
	_, err = transaction(old, func(q query) any {
		for _, step := range upgrades[:11] {
			step(q)
		}
		q.Run("PRAGMA user_version=11")
		q.command("create_project", command.Input{Name: "Measurements"})
		q.command("save_experiment", command.Input{ProjectID: 1, Title: "Repeat", Experiment: &command.Experiment{Day: "2031-03-05", Hypothesis: "H"}})
		q.command("save_resource", command.Input{ProjectID: 1, Name: "Dataset", Kind: "directory", URL: "compute:~/data", Pinned: new(true)})
		q.command("save_weekly", command.Input{ProjectID: 1, Content: "Original draft", ProgressDate: "2031-03-07", ExpectedVersion: i(0)})
		return nil
	})
	must(t, err)
	must(t, old.Close())
	db := database(t, path)
	must(t, storage.Check(db))
	count(t, db, "PRAGMA user_version", len(upgrades))
	count(t, db, "SELECT count(*) FROM experiment WHERE hypothesis='H'", 1)
	count(t, db, "SELECT count(*) FROM resource WHERE pinned=1", 1)
	count(t, db, "SELECT count(*) FROM weekly_draft WHERE content='Original draft' AND version=1", 1)
	cmd(t, db, "sync_draft", command.Input{DraftKey: "task:1:0", Content: `{"values":{"title":"Next step"}}`, ExpectedVersion: i(0)})
	cmd(t, db, "save_view", command.Input{Name: "Plan", ProjectID: 1, View: &command.BoardFilter{Sort: "planDate"}})
	_, err = db.Exec("INSERT INTO attachment VALUES('test','memo','application/octet-stream',X'00415AFF','')")
	must(t, err)
	snapshot := filepath.Join(t.TempDir(), "snapshot.sqlite")
	must(t, Database.Backup(path, snapshot))
	saved := database(t, snapshot)
	must(t, storage.Check(saved))
	count(t, saved, "SELECT count(*) FROM editor_draft WHERE version=1", 1)
	count(t, saved, "SELECT count(*) FROM saved_view WHERE name='Plan'", 1)
	count(t, saved, "SELECT count(*) FROM attachment WHERE hex(data)='00415AFF'", 1)
	count(t, saved, "SELECT count(*) FROM sqlite_master WHERE name='reversals'", 0)
}
