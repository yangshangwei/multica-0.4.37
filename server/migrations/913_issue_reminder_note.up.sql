ALTER TABLE issue_reminder
    ADD COLUMN note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200);
