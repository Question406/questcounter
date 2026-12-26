-- Preserve the creation date of earlier notes without a known publication time.
ALTER TABLE project_knowledge ADD COLUMN published_at TEXT;
