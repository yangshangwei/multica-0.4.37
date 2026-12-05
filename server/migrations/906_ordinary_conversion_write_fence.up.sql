-- Ordinary writers serialize with conversion, then classify using a fresh
-- statement snapshot. NOWAIT avoids reversing existing child/issue lock order.
CREATE FUNCTION lock_ordinary_issue_write(p_issue_id uuid) RETURNS boolean
LANGUAGE plpgsql VOLATILE AS $$
BEGIN
    IF p_issue_id IS NULL THEN RETURN true; END IF;
    PERFORM id FROM issue WHERE id = p_issue_id FOR UPDATE NOWAIT;
    IF NOT FOUND THEN RETURN false; END IF;
    RETURN NOT EXISTS (SELECT 1 FROM issue_collaboration WHERE issue_id = p_issue_id);
EXCEPTION WHEN lock_not_available THEN
    RETURN false;
END;
$$;
