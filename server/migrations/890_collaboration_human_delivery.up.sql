-- Shared collaboration execution is permanently retired. Historical policy
-- remains only to preserve manual tasks' knowledge-automation exclusion.
ALTER TABLE issue_collaboration ALTER COLUMN ai_policy DROP NOT NULL;
ALTER TABLE issue_collaboration ALTER COLUMN ai_policy DROP DEFAULT;

-- Old API/background writers must be stopped before applying this migration.
-- Keep creation independent; even stale administrators cannot reopen execution.
UPDATE collaboration_execution_gate SET enabled = false, host_execution_enabled = false, epoch = epoch + 1;
ALTER TABLE collaboration_execution_gate ADD CONSTRAINT collaboration_execution_retired CHECK (NOT enabled AND NOT host_execution_enabled);

UPDATE collaboration_grant SET revoked_at = now(), epoch = epoch + 1, revocation_reason = 'collaboration_ai_removed' WHERE revoked_at IS NULL;
UPDATE collaboration_business_capability SET revoked_at = now() WHERE revoked_at IS NULL;
UPDATE collaboration_termination SET stop_requested_at = COALESCE(stop_requested_at, now()) WHERE confirmed_at IS NULL;
UPDATE collaboration_command SET state = 'cancelled', reason = 'collaboration_ai_removed' WHERE state = 'waiting';
UPDATE collaboration_batch SET state = 'cancelled', settled_at = now() WHERE state = 'waiting';
UPDATE collaboration_delegation SET state = 'cancelled', disposition_reason = 'collaboration_ai_removed' WHERE state IN ('pending', 'waiting');
UPDATE collaboration_execution_group SET expansion_sealed_at = COALESCE(expansion_sealed_at, now()),
    forced_disposition = COALESCE(forced_disposition, 'stopped'),
    disposition_reason = CASE WHEN forced_disposition IS NULL THEN 'collaboration_ai_removed' ELSE disposition_reason END,
    state = 'ending', wake_pending = false
WHERE settled_at IS NULL;

-- Prove only affirmatively never-authorized runs. Missing process reports or an
-- offline daemon are not termination evidence for any permitted execution.
UPDATE collaboration_run SET sealed_attempt_seq = 0, proof_state = 'never_launched_proven', progress_state = 'settled',
    settled_at = now(), forced_disposition = COALESCE(forced_disposition, 'cancelled'),
    disposition_reason = CASE WHEN forced_disposition IS NULL THEN 'collaboration_ai_removed' ELSE disposition_reason END
WHERE settled_at IS NULL AND progress_state IN ('prepared', 'dispatched', 'preparing')
    AND authorized_attempt_seq = 0 AND started_at IS NULL AND proof_state = 'unknown'
    AND (business_outcome IS NULL OR business_outcome = 'failure');
UPDATE collaboration_run SET forced_disposition = COALESCE(forced_disposition, 'stopped'),
    disposition_reason = CASE WHEN forced_disposition IS NULL THEN 'collaboration_ai_removed' ELSE disposition_reason END,
    progress_state = 'ending'
WHERE settled_at IS NULL;
UPDATE collaboration_runtime_reservation reservation SET released_at = COALESCE(released_at, now())
FROM collaboration_run run WHERE run.id = reservation.run_id
    AND collaboration_managed_execution_ended(run.containment, run.proof_state, run.progress_state, run.settled_at,
        run.authorized_attempt_seq, run.sealed_attempt_seq, run.started_at, run.business_outcome);

-- A whole group can settle only when each retained descendant has its own
-- terminal proof. Unknown descendants keep the original in-flight batch.
UPDATE collaboration_execution_group g SET state = 'cancelled', settled_at = now()
WHERE g.settled_at IS NULL AND NOT EXISTS (
    SELECT 1 FROM collaboration_run r WHERE r.group_id = g.id
      AND NOT collaboration_managed_execution_ended(r.containment, r.proof_state, r.progress_state, r.settled_at,
          r.authorized_attempt_seq, r.sealed_attempt_seq, r.started_at, r.business_outcome)
);
UPDATE collaboration_batch b SET state = 'cancelled', settled_at = now()
FROM collaboration_execution_group g WHERE g.id = b.group_id
    AND g.settled_at IS NOT NULL AND b.state = 'in_flight';
UPDATE collaboration_command c SET state = 'cancelled', reason = 'collaboration_ai_removed'
FROM collaboration_batch b WHERE b.id = c.batch_id AND b.state = 'cancelled' AND c.state = 'in_flight';

-- The session remains the human event-sequence owner. Its retired queue is
-- paused, never used to infer the human task's lifecycle.
UPDATE collaboration_session SET queue_state = 'paused', pause_reason = 'collaboration_ai_removed' WHERE queue_state <> 'closed';
UPDATE collaboration_channel SET queue_state = 'paused', pause_reason = 'collaboration_ai_removed' WHERE queue_state <> 'closed';
