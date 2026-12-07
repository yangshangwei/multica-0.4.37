-- Sealed refusals remain replay fences even after all pending clients settle.
DO $$
BEGIN
    LOCK TABLE collaboration_work_issue, collaboration_operation IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM collaboration_work_issue WHERE input_snapshot IS NOT NULL)
       OR EXISTS (SELECT 1 FROM collaboration_operation WHERE kind = 'personal_work_inputs_create') THEN
        RAISE EXCEPTION 'personal work input history must be retained; disable new inputs and retain compatible writers';
    END IF;
    ALTER TABLE collaboration_work_issue DROP COLUMN IF EXISTS input_snapshot;
END $$;
