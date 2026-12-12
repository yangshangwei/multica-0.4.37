ALTER TABLE chat_session
    DROP COLUMN IF EXISTS reminded_at,
    DROP COLUMN IF EXISTS snooze_note,
    DROP COLUMN IF EXISTS snoozed_until;
