package main

import (
	"database/sql"
	_ "embed"
	"fmt"
	_ "modernc.org/sqlite"
	"net/url"
	"path/filepath"
	"strings"
	"time"
)

//go:embed schema.sql
var schema string

type row map[string]any
type query struct{ *sql.Tx }
type fault struct {
	code    int
	message string
}

func (e fault) Error() string { return e.message }
func require(ok bool, code int, message string) {
	if !ok {
		panic(fault{code, message})
	}
}
func check(err error) {
	if err != nil {
		panic(err)
	}
}

// One connection serializes short snapshots and commands. Network I/O runs outside transactions.
func openDB(path string, init bool) (*sql.DB, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	mode := "rw"
	if init {
		mode = "rwc"
	}
	u := url.URL{Scheme: "file", Path: path}
	db, err := sql.Open("sqlite", u.String()+"?mode="+mode+"&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)&_pragma=synchronous(FULL)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	var v int
	err = db.QueryRow("PRAGMA user_version").Scan(&v)
	if err == nil && (v < 1 || v > len(upgrades)) && !(init && v == 0) {
		err = fmt.Errorf("unknown schema version %d", v)
	}
	if err == nil && init {
		_, err = db.Exec("PRAGMA journal_mode=WAL")
		if err == nil {
			err = upgrade(db, v)
		}
	}
	if err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

// All query, validation and constraint errors abort the full command, including batched inserts.
func transaction(db *sql.DB, fn func(query) any) (out any, err error) {
	tx, err := db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	defer func() {
		if v := recover(); v != nil {
			var ok bool
			if err, ok = v.(error); !ok {
				panic(v)
			}
			out = nil
		}
	}()
	out = fn(query{tx})
	err = tx.Commit()
	return
}
func (q query) exec(s string, args ...any) int64 {
	res, e := q.Exec(s, args...)
	check(e)
	id, e := res.LastInsertId()
	check(e)
	return id
}
func camel(s string) string {
	p := strings.Split(s, "_")
	for i := 1; i < len(p); i++ {
		if len(p[i]) > 0 {
			p[i] = strings.ToUpper(p[i][:1]) + p[i][1:]
		}
	}
	return strings.Join(p, "")
}
func (q query) rows(s string, args ...any) []row {
	rows, e := q.Query(s, args...)
	check(e)
	defer rows.Close()
	names, e := rows.Columns()
	check(e)
	for i, k := range names {
		names[i] = camel(k)
	}
	result := []row{}
	for rows.Next() {
		values := make([]any, len(names))
		ptr := make([]any, len(names))
		for i := range ptr {
			ptr[i] = &values[i]
		}
		check(rows.Scan(ptr...))
		item := row{}
		for i, k := range names {
			item[k] = values[i]
		}
		result = append(result, item)
	}
	check(rows.Err())
	return result
}
func (q query) one(s string, args ...any) row {
	list := q.rows(s, args...)
	require(len(list) > 0, 404, "not_found")
	return list[0]
}
func (q query) number(s string, args ...any) int64 {
	var n int64
	check(q.QueryRow(s, args...).Scan(&n))
	return n
}
func (r row) num(k string) int64  { v, _ := r[k].(int64); return v }
func (r row) str(k string) string { v, _ := r[k].(string); return v }
func now() string                 { return time.Now().UTC().Format(time.RFC3339Nano) }
func normalize(s string) string   { return strings.ToLower(strings.TrimSpace(s)) }
func text(s string, n int) string {
	s = strings.TrimSpace(s)
	require(s != "" && len([]rune(s)) <= n, 422, "invalid_text")
	return s
}
func (q query) project(id int64) row { return q.one("SELECT * FROM project WHERE id=?", id) }
func (q query) projects() []row {
	list := q.rows("SELECT id,name,status,description,version,updated_at FROM project ORDER BY id")
	for _, p := range list {
		counts := map[string]int64{}
		var total int64
		for _, c := range q.rows("SELECT status,count(*) n FROM task WHERE project_id=? AND cancelled=0 GROUP BY status", p["id"]) {
			counts[c.str("status")] = c.num("n")
			total += c.num("n")
		}
		p["counts"] = counts
		p["total"] = total
		p["hasBlocked"] = counts["BLOCKED"] > 0
		// The prefixes are persisted in user titles. Keep old titles readable
		// and compare the date component, independent of language and ID order.
		notes := q.rows(`SELECT * FROM project_knowledge
            WHERE project_id=? AND status='ACTIVE' AND kind='CONVENTION'
            AND (title LIKE 'Project progress · %' OR title LIKE '项目进展 · %' OR title LIKE '專案進展 · %')
            AND date(substr(title, instr(title, ' · ') + 3, 10)) IS NOT NULL
            ORDER BY substr(title, instr(title, ' · ') + 3, 10) DESC, id DESC LIMIT 1`, p["id"])
		if len(notes) > 0 {
			p["latest"] = notes[0]
		}
	}
	return list
}
func (q query) deps(pid int64) []row {
	return q.rows("SELECT d.*,d.depends_on_task_id AS prerequisite_task_id,t.status AS prerequisite_status FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE t.project_id=? ORDER BY d.id", pid)
}
func (q query) board(pid int64) row {
	p := q.project(pid)
	delete(p, "normalizedName")
	cols := map[string][]row{"TODO": {}, "IN_PROGRESS": {}, "BLOCKED": {}, "DONE": {}}
	deps, waiting := map[int64][]int64{}, map[int64][]int64{}
	for _, d := range q.deps(pid) {
		id, pre := d.num("taskId"), d.num("dependsOnTaskId")
		deps[id] = append(deps[id], pre)
		if d["prerequisiteStatus"] != "DONE" {
			waiting[id] = append(waiting[id], pre)
		}
	}
	for _, t := range q.rows("SELECT t.*,b.detail AS blocked_reason FROM task t LEFT JOIN task_block_event b ON t.current_block_event_id=b.id WHERE t.project_id=? AND t.cancelled=0 ORDER BY t.position,t.id", pid) {
		delete(t, "claimHash")
		id := t.num("id")
		t["prerequisites"] = append([]int64{}, deps[id]...)
		t["waitingFor"] = append([]int64{}, waiting[id]...)
		s := t.str("status")
		cols[s] = append(cols[s], t)
	}
	p["cancelled"] = q.rows("SELECT id,title,version FROM task WHERE project_id=? AND cancelled=1", pid)
	p["columns"] = cols
	p["metadataEditing"] = p["status"] == "ACTIVE"
	return p
}
func (q query) detail(pid, id int64) row {
	t := q.one("SELECT * FROM task WHERE project_id=? AND id=?", pid, id)
	delete(t, "claimHash")
	t["prerequisites"] = q.rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.depends_on_task_id WHERE task_id=?", id)
	t["downstreamTasks"] = q.rows("SELECT t.id,t.title,t.status,t.category,t.assignee FROM task_dependency d JOIN task t ON t.id=d.task_id WHERE d.depends_on_task_id=?", id)
	t["currentBlocker"] = nil
	t["completionEvidence"] = nil
	t["history"] = q.rows("SELECT * FROM task_log WHERE task_id=? ORDER BY id", id)
	blocks := q.rows("SELECT * FROM task_block_event WHERE task_id=? ORDER BY id", id)
	for _, b := range blocks {
		if b["id"] == t["currentBlockEventId"] {
			b["blockingTasks"] = q.rows("SELECT t.id,t.title,t.status FROM task_block_dependency d JOIN task t ON t.id=d.blocking_task_id WHERE block_event_id=?", b["id"])
			t["currentBlocker"] = b
		}
		b["blocking"] = q.rows("SELECT * FROM task_block_dependency WHERE block_event_id=?", b["id"])
	}
	t["blocks"] = blocks
	evidence := q.rows("SELECT * FROM task_completion_evidence WHERE task_id=? ORDER BY id", id)
	for _, e := range evidence {
		e["verificationResults"] = q.rows("SELECT * FROM task_completion_verification WHERE evidence_id=? ORDER BY id", e["id"])
		e["verifications"] = e["verificationResults"]
		if e["stage"] == "completion" {
			t["completionEvidence"] = e
		}
	}
	t["evidence"] = evidence
	t["acceptance"] = q.rows("SELECT * FROM acceptance_event WHERE task_id=? ORDER BY id", id)
	return t
}
