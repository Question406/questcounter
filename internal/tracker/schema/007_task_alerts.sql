CREATE TABLE task_alert(
 rule_id INTEGER PRIMARY KEY REFERENCES rule, task_id INTEGER NOT NULL REFERENCES task,
 person TEXT NOT NULL, subject TEXT NOT NULL, follow_at INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX task_alerts ON task_alert(task_id,closed);
