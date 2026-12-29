-- Empty values keep the corresponding setting in automatic mode.
ALTER TABLE project ADD COLUMN icon TEXT NOT NULL DEFAULT '';
ALTER TABLE project ADD COLUMN color TEXT NOT NULL DEFAULT '';
