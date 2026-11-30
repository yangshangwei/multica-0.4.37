DO $$ BEGIN
    RAISE EXCEPTION 'collaboration AI retirement cannot be rolled back; repair forward without restoring execution authority';
END $$;
