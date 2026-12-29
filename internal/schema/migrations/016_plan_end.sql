-- Inclusive last planned day. An empty end means a single date or no plan.
ALTER TABLE task ADD COLUMN plan_end TEXT NOT NULL DEFAULT '';
