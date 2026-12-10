ALTER TABLE inbox_snooze
    ADD COLUMN note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200);
