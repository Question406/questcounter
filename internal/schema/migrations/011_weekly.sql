CREATE TABLE weekly_draft (
 id INTEGER PRIMARY KEY,scope INTEGER NOT NULL,end_day TEXT NOT NULL,content TEXT NOT NULL,
 updated_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1, UNIQUE(scope,end_day));
