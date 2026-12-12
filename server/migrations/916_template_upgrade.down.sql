BEGIN;
LOCK TABLE template_upgrade IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM template_upgrade) THEN
        RAISE EXCEPTION 'preserve template upgrade history before rollback';
    END IF;
END $$;
DROP TABLE template_upgrade;
COMMIT;
