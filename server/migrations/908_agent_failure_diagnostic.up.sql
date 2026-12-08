ALTER TABLE agent_task_queue ADD COLUMN IF NOT EXISTS failure_diagnostic JSONB;
