-- Recipient identity and mention status are frozen in the business transaction.
-- A retry never re-expands a later participant list.
-- name: CreateCollaborationContentNotification :one
INSERT INTO collaboration_notification
    (recipient_user_id, issue_id, event_seq, kind, is_mention, source_kind, source_id)
VALUES (sqlc.arg(recipient_id)::uuid, sqlc.arg(issue_id)::uuid, sqlc.arg(event_seq)::bigint,
        sqlc.arg(kind)::text, sqlc.arg(is_mention)::boolean, sqlc.arg(source_kind)::text, sqlc.narg(source_id)::uuid)
ON CONFLICT (recipient_user_id, issue_id, event_seq) DO NOTHING
RETURNING *;

-- name: ListCollaborationNotifications :many
SELECT sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       COALESCE(s.pin_revision, 0)::bigint AS pin_revision,
       CASE WHEN s.snoozed_until > now() THEN s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision, 0)::bigint AS snooze_revision,
       COALESCE(s.note, '')::text AS snooze_note,
       (n.kind <> 'removed' AND i.id IS NOT NULL AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id)))::boolean AS can_open
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND CASE sqlc.arg(view)::text
      WHEN '' THEN sqlc.arg(include_archived)::boolean OR (n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now()))
      WHEN 'all' THEN n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'unread' THEN n.archived_at IS NULL AND n.read_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'snoozed' THEN n.archived_at IS NULL AND s.snoozed_until > now()
      WHEN 'archived' THEN n.archived_at IS NOT NULL
      ELSE false
  END
  AND (sqlc.narg(before_at)::timestamptz IS NULL
       OR (n.created_at, n.id) < (sqlc.narg(before_at)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY n.created_at DESC, n.id DESC
LIMIT sqlc.arg(row_limit)::int;

-- name: CountUnreadCollaborationNotifications :one
-- A snoozed task leaves the unread badge until it is due, as in the workspace inbox.
SELECT count(*)::bigint
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid AND n.read_at IS NULL AND n.archived_at IS NULL
  AND (s.snoozed_until IS NULL OR s.snoozed_until <= now());

-- name: MarkCollaborationNotificationRead :one
UPDATE collaboration_notification SET read_at = COALESCE(read_at, now())
WHERE id = sqlc.arg(notification_id)::uuid AND recipient_user_id = sqlc.arg(recipient_id)::uuid
RETURNING *;

-- name: ArchiveCollaborationNotification :one
UPDATE collaboration_notification SET archived_at = COALESCE(archived_at, now())
WHERE id = sqlc.arg(notification_id)::uuid AND recipient_user_id = sqlc.arg(recipient_id)::uuid
RETURNING *;

-- name: UnarchiveCollaborationNotification :one
UPDATE collaboration_notification SET archived_at = NULL
WHERE id = sqlc.arg(notification_id)::uuid AND recipient_user_id = sqlc.arg(recipient_id)::uuid
RETURNING *;

-- name: MarkCollaborationIssueNotificationsRead :execrows
UPDATE collaboration_notification SET read_at = now()
WHERE recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND issue_id = sqlc.arg(issue_id)::uuid
  AND archived_at IS NULL
  AND read_at IS NULL;

-- name: ArchiveCollaborationIssueNotifications :execrows
UPDATE collaboration_notification SET archived_at = now()
WHERE recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND issue_id = sqlc.arg(issue_id)::uuid
  AND archived_at IS NULL;

-- name: UnarchiveCollaborationIssueNotifications :execrows
UPDATE collaboration_notification SET archived_at = NULL
WHERE recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND issue_id = sqlc.arg(issue_id)::uuid
  AND archived_at IS NOT NULL;

-- name: MarkAllCollaborationNotificationsRead :execrows
-- Bulk actions skip snoozed tasks, as the workspace inbox does.
UPDATE collaboration_notification SET read_at = now()
WHERE recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND archived_at IS NULL
  AND read_at IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM issue i
      JOIN inbox_snooze s ON s.workspace_id = i.workspace_id
        AND s.recipient_type = 'member' AND s.recipient_id = collaboration_notification.recipient_user_id
        AND s.group_kind = 'issue' AND s.group_id = i.id
      WHERE i.id = collaboration_notification.issue_id AND collaboration_notification.kind <> 'removed'
        AND s.snoozed_until > now()
        AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = i.id
                     AND p.user_id = collaboration_notification.recipient_user_id AND p.revoked_at IS NULL)
             OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                        AND m.user_id = collaboration_notification.recipient_user_id)));

-- name: ArchiveReadCollaborationNotifications :execrows
UPDATE collaboration_notification SET archived_at = now()
WHERE recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND archived_at IS NULL
  AND read_at IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM issue i
      JOIN inbox_snooze s ON s.workspace_id = i.workspace_id
        AND s.recipient_type = 'member' AND s.recipient_id = collaboration_notification.recipient_user_id
        AND s.group_kind = 'issue' AND s.group_id = i.id
      WHERE i.id = collaboration_notification.issue_id AND collaboration_notification.kind <> 'removed'
        AND s.snoozed_until > now()
        AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = i.id
                     AND p.user_id = collaboration_notification.recipient_user_id AND p.revoked_at IS NULL)
             OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                        AND m.user_id = collaboration_notification.recipient_user_id)));

-- name: GetOwnedCollaborationNotification :one
SELECT sqlc.embed(n), COALESCE(s.snoozed_until > now(), false)::boolean AS is_snoozed
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.id = sqlc.arg(notification_id)::uuid AND n.recipient_user_id = sqlc.arg(recipient_id)::uuid;

-- name: CountActiveCollaborationNotifications :one
SELECT count(*)::bigint
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid AND n.archived_at IS NULL
  AND (s.snoozed_until IS NULL OR s.snoozed_until <= now());

-- name: ListCollaborationNotificationsAfter :many
SELECT sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       COALESCE(s.pin_revision, 0)::bigint AS pin_revision,
       CASE WHEN s.snoozed_until > now() THEN s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision, 0)::bigint AS snooze_revision,
       COALESCE(s.note, '')::text AS snooze_note,
       (n.kind <> 'removed' AND i.id IS NOT NULL AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id)))::boolean AS can_open
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND CASE sqlc.arg(view)::text
      WHEN '' THEN sqlc.arg(include_archived)::boolean OR (n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now()))
      WHEN 'all' THEN n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'unread' THEN n.archived_at IS NULL AND n.read_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'snoozed' THEN n.archived_at IS NULL AND s.snoozed_until > now()
      WHEN 'archived' THEN n.archived_at IS NOT NULL
      ELSE false
  END
  AND (sqlc.narg(after_at)::timestamptz IS NULL OR (n.created_at,n.id) > (sqlc.narg(after_at)::timestamptz,sqlc.narg(after_id)::uuid))
ORDER BY n.created_at ASC,n.id ASC
LIMIT sqlc.arg(row_limit)::int;

-- name: ListCollaborationNotificationsAtOrBefore :many
SELECT sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       COALESCE(s.pin_revision, 0)::bigint AS pin_revision,
       CASE WHEN s.snoozed_until > now() THEN s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision, 0)::bigint AS snooze_revision,
       COALESCE(s.note, '')::text AS snooze_note,
       (n.kind <> 'removed' AND i.id IS NOT NULL AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id)))::boolean AS can_open
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid
  AND CASE sqlc.arg(view)::text
      WHEN '' THEN sqlc.arg(include_archived)::boolean OR (n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now()))
      WHEN 'all' THEN n.archived_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'unread' THEN n.archived_at IS NULL AND n.read_at IS NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
      WHEN 'snoozed' THEN n.archived_at IS NULL AND s.snoozed_until > now()
      WHEN 'archived' THEN n.archived_at IS NOT NULL
      ELSE false
  END
  AND (n.created_at,n.id) <= (sqlc.arg(center_at)::timestamptz,sqlc.arg(center_id)::uuid)
ORDER BY n.created_at DESC,n.id DESC
LIMIT sqlc.arg(row_limit)::int;

-- name: GetOldestUnreadCollaborationNotification :one
SELECT sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       COALESCE(s.pin_revision, 0)::bigint AS pin_revision,
       CASE WHEN s.snoozed_until > now() THEN s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision, 0)::bigint AS snooze_revision,
       COALESCE(s.note, '')::text AS snooze_note,
       (n.kind <> 'removed' AND i.id IS NOT NULL AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id)))::boolean AS can_open
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id=sqlc.arg(recipient_id)::uuid AND n.read_at IS NULL AND n.archived_at IS NULL
  AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
ORDER BY n.created_at ASC,n.id ASC LIMIT 1;

-- name: GetNewestActiveCollaborationNotification :one
SELECT sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       COALESCE(s.pin_revision, 0)::bigint AS pin_revision,
       CASE WHEN s.snoozed_until > now() THEN s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision, 0)::bigint AS snooze_revision,
       COALESCE(s.note, '')::text AS snooze_note,
       (n.kind <> 'removed' AND i.id IS NOT NULL AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id)))::boolean AS can_open
FROM collaboration_notification n
LEFT JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
LEFT JOIN inbox_snooze s ON n.kind <> 'removed' AND s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
WHERE n.recipient_user_id=sqlc.arg(recipient_id)::uuid AND n.archived_at IS NULL
  AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
ORDER BY n.created_at DESC,n.id DESC LIMIT 1;

-- One newest representative per pinned, readable, unsnoozed task. The first
-- page carries these so a pin older than the loaded window still leads the list.
-- name: ListPinnedCollaborationNotifications :many
SELECT DISTINCT ON (n.issue_id) sqlc.embed(n), COALESCE(i.title, '')::text AS issue_title,
       COALESCE(i.status, '')::text AS issue_status,
       COALESCE(w.name, '')::text AS workspace_name,
       i.workspace_id AS workspace_id,
       s.pinned_at AS pinned_at,
       s.pin_revision AS pin_revision,
       s.revision AS snooze_revision,
       s.note AS snooze_note
FROM collaboration_notification n
JOIN issue i ON i.id = n.issue_id
LEFT JOIN workspace w ON w.id = i.workspace_id
JOIN inbox_snooze s ON s.workspace_id = i.workspace_id
  AND s.recipient_type = 'member' AND s.recipient_id = n.recipient_user_id
  AND s.group_kind = 'issue' AND s.group_id = n.issue_id
WHERE n.recipient_user_id = sqlc.arg(recipient_id)::uuid AND n.kind <> 'removed' AND n.archived_at IS NULL
  AND s.pinned_at IS NOT NULL AND (s.snoozed_until IS NULL OR s.snoozed_until <= now())
  AND (NOT sqlc.arg(unread_only)::boolean OR n.read_at IS NULL)
  AND (EXISTS (SELECT 1 FROM issue_participant p WHERE p.issue_id = n.issue_id
                   AND p.user_id = n.recipient_user_id AND p.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM member m WHERE m.workspace_id = i.workspace_id
                      AND m.user_id = n.recipient_user_id))
ORDER BY n.issue_id, n.created_at DESC, n.id DESC;
