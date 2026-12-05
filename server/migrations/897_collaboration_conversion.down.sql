DO $$ BEGIN RAISE EXCEPTION 'Conversion data and retained recovery cannot be downgraded; disable new conversion and fix forward'; END $$;
