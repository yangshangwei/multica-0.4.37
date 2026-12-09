ALTER TABLE inbox_snooze
    ADD COLUMN pinned_at timestamptz,
    ADD COLUMN pin_revision bigint NOT NULL DEFAULT 0 CHECK (pin_revision >= 0);
