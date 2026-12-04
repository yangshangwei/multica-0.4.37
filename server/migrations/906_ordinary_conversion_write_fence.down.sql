DO $$ BEGIN RAISE EXCEPTION 'Ordinary write fencing cannot be removed while converted issues may exist'; END $$;
