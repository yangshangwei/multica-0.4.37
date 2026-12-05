DO $$ BEGIN RAISE EXCEPTION 'Retained conversion object attempts cannot be downgraded'; END $$;
