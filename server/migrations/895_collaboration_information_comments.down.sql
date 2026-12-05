-- Keep the question/reply relationship once any thread contains comments.
DO $$
BEGIN
    LOCK TABLE comment IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM comment WHERE information_request_id IS NOT NULL) THEN
        RAISE EXCEPTION 'information comment associations must be retained; disable entry points instead';
    END IF;
END $$;
ALTER TABLE comment DROP COLUMN information_request_id;
