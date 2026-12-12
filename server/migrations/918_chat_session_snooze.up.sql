ALTER TABLE chat_session
    ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS snooze_note TEXT NOT NULL DEFAULT '' CHECK (char_length(snooze_note) <= 200),
    ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ;
