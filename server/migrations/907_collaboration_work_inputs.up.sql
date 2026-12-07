ALTER TABLE collaboration_work_issue
ADD COLUMN IF NOT EXISTS input_snapshot jsonb;
