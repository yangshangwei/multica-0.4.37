DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM inbox_snooze WHERE pinned_at IS NOT NULL) THEN
        RAISE EXCEPTION 'unpin retained inbox groups before rollback';
    END IF;
END $$;
ALTER TABLE inbox_snooze
    DROP COLUMN pin_revision,
    DROP COLUMN pinned_at;
