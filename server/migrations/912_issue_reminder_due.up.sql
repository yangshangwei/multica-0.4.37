CREATE INDEX CONCURRENTLY idx_issue_reminder_due ON issue_reminder (remind_at, workspace_id, user_id, issue_id) WHERE reminded_at IS NULL;
