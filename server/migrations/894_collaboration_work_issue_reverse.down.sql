-- Populated associations are retained idempotency evidence. Roll back the
-- application entry points instead of deleting mappings or their uniqueness.
DO $$
BEGIN
    IF to_regclass('collaboration_work_issue') IS NOT NULL THEN
        LOCK TABLE collaboration_work_issue IN ACCESS EXCLUSIVE MODE;
        IF EXISTS (SELECT 1 FROM collaboration_work_issue) THEN
            RAISE EXCEPTION 'personal work associations must be retained; disable entry points instead';
        END IF;
    END IF;
END $$;
DROP INDEX IF EXISTS collaboration_work_issue_reverse_idx;
