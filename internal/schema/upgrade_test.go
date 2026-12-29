package schema_test

import (
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/reminders"
	"github.com/Question406/questcounter/internal/reports"
	"github.com/Question406/questcounter/internal/research"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/testkit"
)

var initialSQL = func() string {
	b, err := os.ReadFile("migrations/001_board.sql")
	if err != nil {
		panic(err)
	}
	return string(b)
}()

func TestUpgradeAndCreationReceipts(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v1.sqlite")
	old, e := sql.Open("sqlite", path)
	testkit.Must(t, e)
	_, e = old.Exec(initialSQL)
	testkit.Must(t, e)
	_, e = old.Exec("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(7,'A','a','','')")
	testkit.Must(t, e)
	testkit.Must(t, old.Close())
	db := testkit.Open(t, path)
	a := command.Input{ProjectID: 7, RequestID: "fixed", Tasks: []command.Task{{Title: "intentional"}}}
	first, _ := json.Marshal(testkit.Call(t, db, "create_tasks", a))
	testkit.Must(t, db.Close())
	db = testkit.Open(t, path)
	again, _ := json.Marshal(testkit.Call(t, db, "create_tasks", a))
	testkit.Want(t, string(first), string(again))
	a.Tasks[0].Title = "other"
	testkit.Rejects(t, db, "create_tasks", a, "request_id")
	a.Tasks[0].Title = "intentional"
	a.RequestID = "copy"
	testkit.Call(t, db, "create_tasks", a)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE project_id=7", 2)
	testkit.Count(t, db, "PRAGMA user_version", schema.Board.Version)
	testkit.Must(t, storage.Check(db))
}

func TestFailedUpgradePreservesOriginalSchema(t *testing.T) {
	path := filepath.Join(t.TempDir(), "failed.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	t.Cleanup(func() { testkit.Must(t, old.Close()) })
	_, err = old.Exec(initialSQL)
	testkit.Must(t, err)
	// A malformed rule causes the channel migration to fail after earlier
	// schema changes have already run inside the upgrade transaction.
	_, err = old.Exec(`INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Test','test','','');
	INSERT INTO rule(project_id,title,spec,enabled) VALUES(1,'Review','invalid',1);`)
	testkit.Must(t, err)
	if err = schema.Board.Upgrade(old, 1); err == nil {
		t.Fatal("expected the malformed rule to abort the upgrade")
	}
	testkit.Count(t, old, "PRAGMA user_version", 1)
	testkit.Count(t, old, "SELECT count(*) FROM sqlite_master WHERE name IN ('creation','channel')", 0)
	testkit.Count(t, old, "SELECT count(*) FROM rule WHERE spec='invalid'", 1)
	testkit.Count(t, old, "SELECT count(*) FROM pragma_table_info('project') WHERE name='defaults'", 0)
}

func TestPlanningUpgradeKeepsClaimedTask(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v5.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	const token = "original-client"
	_, err = storage.Transact(t.Context(), old, func(q storage.Tx) any {
		schema.InstallThrough(q, 5)
		q.Run("PRAGMA user_version=5")
		q.Run("INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Test','test','','')")
		q.Run(`INSERT INTO task(id,project_id,title,description,status,category,sort_order,position,version,assignee,due,claim_hash,claimed_at,created_at,updated_at)
		VALUES(1,1,'Review','Check results','IN_PROGRESS','TEST',3,4,8,'Kai','2099-01-01',?,'','','')`, fmt.Sprintf("%x", sha256.Sum256([]byte(token))))
		return nil
	})
	testkit.Must(t, err)
	testkit.Must(t, old.Close())

	db := testkit.Open(t, path)
	testkit.Must(t, storage.Check(db))
	testkit.Count(t, db, "PRAGMA user_version", schema.Board.Version)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='' AND day_pinned=0 AND day_order=0 AND version=8", 1)
	testkit.Count(t, db, "SELECT count(*) FROM check_item", 0)
	testkit.Count(t, db, "SELECT count(*) FROM task_alert", 0)
	testkit.Call(t, db, "plan_task", command.Input{TaskID: 1, ExpectedVersion: new(int64(8)), PlanDate: "2098-12-28"})
	testkit.Call(t, db, "save_check_item", command.Input{TaskID: 1, ExpectedVersion: new(int64(9)), Title: "Read report"})
	testkit.Count(t, db, `SELECT count(*) FROM task WHERE title='Review' AND description='Check results' AND status='IN_PROGRESS'
	 AND sort_order=3 AND position=4 AND assignee='Kai' AND due='2099-01-01' AND plan_date='2098-12-28'`, 1)
	testkit.Call(t, db, "block_task", command.Input{TaskID: 1, ClaimToken: token, Detail: "Awaiting review"})
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE id=1 AND status='BLOCKED' AND assignee='Kai'", 1)
}

func TestResearchUpgradePreservesPersonalWorkspace(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v7.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	_, err = storage.Transact(t.Context(), old, func(q storage.Tx) any {
		schema.InstallThrough(q, 7)
		q.Run("PRAGMA user_version=7")
		q.Run(`INSERT INTO project(id,name,normalized_name,created_at,updated_at) VALUES(1,'Study','study','2027-01-01','2027-01-01');
  INSERT INTO task(id,project_id,title,status,category,sort_order,position,version,assignee,due,plan_date,day_pinned,day_order,created_at,updated_at)
  VALUES(1,1,'Review','TODO','TEST',1,2,4,'Jo','2099-02-07','2099-02-02',1,3,'','');
  INSERT INTO check_item(task_id,title,checked) VALUES(1,'Check data',1);
  INSERT INTO project_knowledge(project_id,kind,title,content,created_by,created_at,status) VALUES(1,'DECISION','Sampling','Reduce noise','Jo','2027-01-01T03:00:00Z','ACTIVE')`)
		reminders.TaskAlert(q, 1, 1, "Morgan", "Data quality", command.Input{FirstAt: "2099-02-01T10:00", Timezone: "UTC"})
		return nil
	})
	testkit.Must(t, err)
	testkit.Must(t, old.Close())
	db := testkit.Open(t, path)
	testkit.Must(t, storage.Check(db))
	testkit.Count(t, db, "PRAGMA user_version", schema.Board.Version)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_date='2099-02-02' AND day_pinned=1 AND day_order=3 AND due='2099-02-07' AND assignee='Jo' AND version=4", 1)
	testkit.Count(t, db, "SELECT count(*) FROM check_item WHERE checked=1", 1)
	testkit.Count(t, db, "SELECT count(*) FROM rule WHERE enabled=1 AND next_at=unixepoch('2099-02-01 10:00')", 1)
	_, err = storage.Transact(t.Context(), db, func(q storage.Tx) any {
		testkit.Want(t, reminders.Followups(q, 0)[0].Str("person"), "Morgan")
		testkit.Want(t, reports.Timeline(q, 1, reports.ViewerZone("UTC"))[0].Str("day"), "2027-01-01")
		testkit.Want(t, len(research.Experiments(q, 1)), 0)
		testkit.Want(t, len(research.Resources(q, 1)), 0)
		return nil
	})
	testkit.Must(t, err)
}

func TestUpgradeFromResearchBoard(t *testing.T) {
	path := filepath.Join(t.TempDir(), "research.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	_, err = storage.Transact(t.Context(), old, func(q storage.Tx) any {
		schema.InstallThrough(q, 11)
		q.Run("PRAGMA user_version=11")
		q.Run("INSERT INTO project(name,normalized_name,created_at,updated_at) VALUES('Measurements','measurements','','')")
		return nil
	})
	testkit.Must(t, err)
	testkit.Call(t, old, "save_experiment", command.Input{ProjectID: 1, Title: "Repeat", Experiment: &command.Experiment{Day: "2031-03-05", Hypothesis: "H"}})
	testkit.Call(t, old, "save_resource", command.Input{ProjectID: 1, Name: "Dataset", Kind: "directory", URL: "compute:~/data", Pinned: new(true)})
	testkit.Call(t, old, "save_weekly", command.Input{ProjectID: 1, Content: "Original draft", ProgressDate: "2031-03-07", ExpectedVersion: new(int64(0))})
	testkit.Must(t, old.Close())
	db := testkit.Open(t, path)
	testkit.Must(t, storage.Check(db))
	testkit.Count(t, db, "PRAGMA user_version", schema.Board.Version)
	testkit.Count(t, db, "SELECT count(*) FROM experiment WHERE hypothesis='H'", 1)
	testkit.Count(t, db, "SELECT count(*) FROM resource WHERE pinned=1", 1)
	testkit.Count(t, db, "SELECT count(*) FROM weekly_draft WHERE content='Original draft' AND version=1", 1)
	testkit.Call(t, db, "sync_draft", command.Input{DraftKey: "task:1:0", Content: `{"values":{"title":"Next step"}}`, ExpectedVersion: new(int64(0))})
	testkit.Call(t, db, "save_view", command.Input{Name: "Plan", ProjectID: 1, View: &command.BoardFilter{Sort: "planDate"}})
	_, err = db.Exec("INSERT INTO attachment VALUES('test','memo','application/octet-stream',X'00415AFF','')")
	testkit.Must(t, err)
	snapshot := filepath.Join(t.TempDir(), "snapshot.sqlite")
	testkit.Must(t, schema.Board.Backup(path, snapshot))
	saved := testkit.Open(t, snapshot)
	testkit.Must(t, storage.Check(saved))
	testkit.Count(t, saved, "SELECT count(*) FROM editor_draft WHERE version=1", 1)
	testkit.Count(t, saved, "SELECT count(*) FROM saved_view WHERE name='Plan'", 1)
	testkit.Count(t, saved, "SELECT count(*) FROM attachment WHERE hex(data)='00415AFF'", 1)
	testkit.Count(t, saved, "SELECT count(*) FROM sqlite_master WHERE name='reversals'", 0)
}

func TestProjectAppearanceUpgradePreservesMetadata(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v14.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	_, err = storage.Transact(t.Context(), old, func(q storage.Tx) any {
		schema.InstallThrough(q, 14)
		q.Run("PRAGMA user_version=14")
		q.Run("INSERT INTO project(id,name,normalized_name,description,version,created_at,updated_at) VALUES(9,'Lab','lab','Report',7,'','t')")
		return nil
	})
	testkit.Must(t, err)
	testkit.Must(t, old.Close())
	db := testkit.Open(t, path)
	testkit.Count(t, db, "SELECT count(*) FROM project WHERE id=9 AND name='Lab' AND description='Report' AND version=7 AND updated_at='t' AND icon='' AND color=''", 1)
	testkit.Must(t, storage.Check(db))
}

func TestPlanEndUpgradePreservesExistingDays(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v15.sqlite")
	old, err := sql.Open("sqlite", path)
	testkit.Must(t, err)
	_, err = storage.Transact(t.Context(), old, func(q storage.Tx) any {
		schema.InstallThrough(q, 15)
		q.Run("PRAGMA user_version=15")
		q.Run(`INSERT INTO project(id,name,normalized_name,icon,color,created_at,updated_at)
  VALUES(1,'Study','study','star','#4590ab','','');
  INSERT INTO task(id,project_id,title,status,category,sort_order,position,version,due,plan_date,day_pinned,day_order,created_at,updated_at)
  VALUES(1,1,'Review','TODO','TEST',1,2,4,'2099-02-07','2099-02-02',1,3,'','')`)
		return nil
	})
	testkit.Must(t, err)
	testkit.Must(t, old.Close())
	db := testkit.Open(t, path)
	testkit.Count(t, db, "PRAGMA user_version", schema.Board.Version)
	testkit.Count(t, db, "SELECT count(*) FROM task WHERE plan_end='' AND plan_date='2099-02-02' AND day_pinned=1 AND day_order=3 AND due='2099-02-07' AND version=4", 1)
	testkit.Count(t, db, "SELECT count(*) FROM project WHERE icon='star' AND color='#4590ab'", 1)
	testkit.Must(t, storage.Check(db))
}
