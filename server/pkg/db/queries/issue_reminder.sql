-- name: ListIssueRemindersByUser :many
SELECT r.*
FROM issue_reminder r
JOIN issue i ON i.id = r.issue_id AND i.workspace_id = r.workspace_id
WHERE r.workspace_id = $1
  AND r.user_id = $2
ORDER BY r.remind_at ASC, r.id ASC;

-- name: GetIssueReminder :one
SELECT r.*
FROM issue_reminder r
WHERE r.workspace_id = $1
  AND r.user_id = $2
  AND r.issue_id = $3;

-- name: UpsertIssueReminder :one
INSERT INTO issue_reminder (workspace_id, user_id, issue_id, remind_at, note, reminded_at)
VALUES ($1, $2, $3, $4, $5, NULL)
ON CONFLICT (workspace_id, user_id, issue_id)
DO UPDATE SET
    remind_at = EXCLUDED.remind_at,
    note = EXCLUDED.note,
    reminded_at = NULL,
    updated_at = now()
RETURNING *;

-- name: DeleteIssueReminder :execrows
DELETE FROM issue_reminder
WHERE workspace_id = $1
  AND user_id = $2
  AND issue_id = $3;

-- name: DeleteIssueRemindersByIssue :exec
DELETE FROM issue_reminder
WHERE workspace_id = $1
  AND issue_id = $2;

-- name: CleanupTerminalIssueReminders :exec
DELETE FROM issue_reminder r
WHERE NOT EXISTS (
    SELECT 1
    FROM issue i
    LEFT JOIN issue_status s ON s.workspace_id = i.workspace_id AND s.key = i.status
    WHERE i.id = r.issue_id
      AND i.workspace_id = r.workspace_id
      AND COALESCE(s.category, i.status) NOT IN ('done', 'cancelled')
);

-- name: ListDueIssueReminders :many
SELECT r.id,
       r.workspace_id,
       r.user_id,
       r.issue_id,
       r.remind_at,
       r.note,
       i.title AS issue_title,
       i.number AS issue_number
FROM issue_reminder r
JOIN issue i ON i.id = r.issue_id AND i.workspace_id = r.workspace_id
LEFT JOIN issue_status s ON s.workspace_id = i.workspace_id AND s.key = i.status
WHERE r.reminded_at IS NULL
  AND r.remind_at <= now()
  AND COALESCE(s.category, i.status) NOT IN ('done', 'cancelled')
ORDER BY r.remind_at ASC, r.id ASC
LIMIT 100;

-- name: MarkIssueReminderDelivered :one
UPDATE issue_reminder
SET reminded_at = now(),
    updated_at = now()
WHERE id = $1
  AND reminded_at IS NULL
RETURNING *;
