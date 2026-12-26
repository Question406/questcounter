ALTER TABLE task ADD COLUMN plan_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE task ADD COLUMN day_pinned INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE task ADD COLUMN day_order INTEGER NOT NULL DEFAULT 0;
 CREATE INDEX day_plan ON task(plan_date, day_pinned, day_order);
 CREATE TABLE check_item(id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES task, title TEXT NOT NULL, checked INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX checklist ON check_item(task_id, id);
