CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_session_snooze_due
    ON chat_session (snoozed_until)
    WHERE snoozed_until IS NOT NULL AND status = 'active';
