CREATE TABLE experiment (
 id INTEGER PRIMARY KEY,project_id INTEGER NOT NULL REFERENCES project,source_task_id INTEGER REFERENCES task,
 title TEXT NOT NULL,day TEXT NOT NULL,hypothesis TEXT NOT NULL,configuration TEXT NOT NULL,
 baseline TEXT NOT NULL,metrics TEXT NOT NULL,criteria TEXT NOT NULL,results TEXT NOT NULL,
 gpu TEXT NOT NULL,gpu_hours REAL,wandb TEXT NOT NULL,conclusion TEXT NOT NULL,next_step TEXT NOT NULL,
 archived INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);
 CREATE INDEX experiment_dates ON experiment(project_id,archived,day,id);
 CREATE TABLE experiment_revision (
 experiment_id INTEGER NOT NULL REFERENCES experiment,version INTEGER NOT NULL,record TEXT NOT NULL,
 PRIMARY KEY(experiment_id,version));
