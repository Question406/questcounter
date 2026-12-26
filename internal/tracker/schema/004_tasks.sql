ALTER TABLE task ADD COLUMN planned_owner TEXT NOT NULL DEFAULT '';
 UPDATE task SET planned_owner=coalesce(assignee,'') WHERE status='TODO';
 ALTER TABLE task ADD COLUMN cancelled INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE task_block_event ADD COLUMN review_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE rule ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;
