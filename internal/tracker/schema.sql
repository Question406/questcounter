CREATE TABLE IF NOT EXISTS project (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, normalized_name TEXT UNIQUE NOT NULL, description TEXT,
 status TEXT NOT NULL DEFAULT 'ACTIVE', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1, board_version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS task (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES project,
 title TEXT NOT NULL, description TEXT, status TEXT NOT NULL CHECK(status IN('TODO','IN_PROGRESS','BLOCKED','DONE')),
 category TEXT NOT NULL, sort_order INTEGER NOT NULL, position INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 assignee TEXT, due TEXT, claim_hash TEXT, claimed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 current_block_event_id INTEGER REFERENCES task_block_event DEFERRABLE INITIALLY DEFERRED,
 UNIQUE(project_id,sort_order)
);
CREATE INDEX IF NOT EXISTS lanes ON task(project_id,status,position);
CREATE TABLE IF NOT EXISTS task_dependency (
 id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, depends_on_task_id INTEGER NOT NULL REFERENCES task,
 created_at TEXT NOT NULL, CHECK(task_id<>depends_on_task_id), UNIQUE(task_id,depends_on_task_id)
);
CREATE TABLE IF NOT EXISTS task_log (
 id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, from_status TEXT, to_status TEXT NOT NULL,
 note TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history ON task_log(task_id,id);
CREATE TABLE IF NOT EXISTS task_block_event (
 id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, reason_type TEXT NOT NULL,
 detail TEXT NOT NULL, blocked_by TEXT NOT NULL, blocked_at TEXT NOT NULL, cleared_at TEXT
);
CREATE TABLE IF NOT EXISTS task_block_dependency (
 id INTEGER PRIMARY KEY, block_event_id INTEGER NOT NULL REFERENCES task_block_event, blocking_task_id INTEGER NOT NULL REFERENCES task
);
CREATE TABLE IF NOT EXISTS task_completion_evidence (
 id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, summary TEXT NOT NULL,
 changed_files TEXT, commit_ref TEXT, completed_by TEXT NOT NULL, completed_at TEXT NOT NULL,
 stage TEXT NOT NULL DEFAULT 'completion'
);
CREATE TABLE IF NOT EXISTS task_completion_verification (
 id INTEGER PRIMARY KEY, evidence_id INTEGER NOT NULL REFERENCES task_completion_evidence,
 name TEXT NOT NULL, result TEXT NOT NULL, detail TEXT
);
CREATE TABLE IF NOT EXISTS acceptance_event (
 id INTEGER PRIMARY KEY, event_id TEXT UNIQUE NOT NULL, project_id INTEGER NOT NULL REFERENCES project,
 task_id INTEGER NOT NULL REFERENCES task, actor TEXT NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_knowledge (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES project, kind TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL,
 tags TEXT NOT NULL DEFAULT '', source_task_id INTEGER REFERENCES task, source_commit TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'DRAFT'
);
CREATE INDEX IF NOT EXISTS knowledge ON project_knowledge(project_id,status,title);
CREATE TABLE IF NOT EXISTS rule (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES project, title TEXT NOT NULL, spec TEXT NOT NULL,
 enabled INTEGER NOT NULL, next_at INTEGER, version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS schedule ON rule(enabled,next_at);
CREATE TABLE IF NOT EXISTS delivery (
 id INTEGER PRIMARY KEY, rule_id INTEGER NOT NULL REFERENCES rule, event_id TEXT NOT NULL, title TEXT NOT NULL,
 due INTEGER NOT NULL, target TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
 retry_at INTEGER, last_result TEXT NOT NULL DEFAULT '', sent_at INTEGER, seen INTEGER NOT NULL DEFAULT 0,
 UNIQUE(event_id,target)
);
CREATE INDEX IF NOT EXISTS retry ON delivery(status,retry_at);
PRAGMA user_version=1;
