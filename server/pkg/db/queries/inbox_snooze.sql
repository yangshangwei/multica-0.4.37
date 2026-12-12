-- name: EnsureInboxSnooze :exec
INSERT INTO inbox_snooze (workspace_id, recipient_type, recipient_id, group_kind, group_id)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (workspace_id, recipient_type, recipient_id, group_kind, group_id) DO NOTHING;

-- name: LockInboxSnooze :one
SELECT * FROM inbox_snooze
WHERE workspace_id=$1 AND recipient_type=$2 AND recipient_id=$3 AND group_kind=$4 AND group_id=$5
FOR UPDATE;

-- name: GetInboxSnooze :one
SELECT * FROM inbox_snooze
WHERE workspace_id=$1 AND recipient_type=$2 AND recipient_id=$3 AND group_kind=$4 AND group_id=$5;

-- name: ListDueInboxSnoozes :many
SELECT * FROM inbox_snooze
WHERE snoozed_until IS NOT NULL AND snoozed_until<=now()
ORDER BY snoozed_until, workspace_id, recipient_id, group_id
LIMIT 100;

-- name: SetInboxPin :one
UPDATE inbox_snooze
SET pinned_at=CASE WHEN sqlc.arg(pinned)::boolean THEN COALESCE(pinned_at,clock_timestamp()) ELSE NULL::timestamptz END,
    pin_revision=pin_revision+1
WHERE workspace_id=sqlc.arg(workspace_id) AND recipient_type=sqlc.arg(recipient_type)
  AND recipient_id=sqlc.arg(recipient_id) AND group_kind=sqlc.arg(group_kind) AND group_id=sqlc.arg(group_id)
  AND pin_revision=sqlc.arg(expected_revision)
RETURNING *;

-- name: DeleteMemberInboxSnoozes :exec
WITH sources AS (
    DELETE FROM inbox_critical_source WHERE inbox_critical_source.workspace_id=$1 AND inbox_critical_source.recipient_type='member' AND inbox_critical_source.recipient_id=$2
)
DELETE FROM inbox_snooze s
WHERE s.workspace_id=$1 AND s.recipient_type='member' AND s.recipient_id=$2
  AND NOT (s.group_kind='issue' AND EXISTS (
      SELECT 1 FROM issue_participant p
      WHERE p.issue_id=s.group_id AND p.user_id=s.recipient_id AND p.revoked_at IS NULL
  ));
