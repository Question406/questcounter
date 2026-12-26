ALTER TABLE project_knowledge ADD COLUMN progress_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE project_knowledge ADD COLUMN review_date TEXT NOT NULL DEFAULT '';
 ALTER TABLE project_knowledge ADD COLUMN supersedes INTEGER REFERENCES project_knowledge;
