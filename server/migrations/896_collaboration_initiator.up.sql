-- Collaboration authority is independent of the issue's historical author.
ALTER TABLE issue_collaboration ADD COLUMN IF NOT EXISTS initiator_user_id uuid;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM issue_collaboration c
        LEFT JOIN issue i ON i.id = c.issue_id
        LEFT JOIN "user" u ON u.id = i.creator_id
        WHERE c.initiator_user_id IS NULL
          AND (i.id IS NULL OR i.creator_type <> 'member' OR u.id IS NULL)
    ) THEN
        RAISE EXCEPTION 'collaboration_initiator_backfill_invalid: repair missing or nonhuman historical initiators before retrying';
    END IF;
END $$;

UPDATE issue_collaboration c SET initiator_user_id = i.creator_id
FROM issue i WHERE i.id = c.issue_id AND c.initiator_user_id IS NULL;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM issue_collaboration c LEFT JOIN "user" u ON u.id = c.initiator_user_id WHERE u.id IS NULL) THEN
        RAISE EXCEPTION 'collaboration_initiator_invalid: initiator account missing';
    END IF;
END $$;

ALTER TABLE issue_collaboration ALTER COLUMN initiator_user_id SET NOT NULL;
