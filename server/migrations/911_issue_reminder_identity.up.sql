CREATE UNIQUE INDEX CONCURRENTLY idx_issue_reminder_identity ON issue_reminder (workspace_id, user_id, issue_id);
