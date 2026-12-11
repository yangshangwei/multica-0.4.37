-- name: GetInboxEntrySummary :one
WITH representatives AS MATERIALIZED (
 SELECT DISTINCT ON (CASE WHEN i.issue_id IS NULL THEN 'item' ELSE 'issue' END,COALESCE(i.issue_id,i.id))
  i.id, CASE WHEN s.snoozed_until<=now() THEN false ELSE i.read END AS effective_read,
  GREATEST(i.created_at,CASE WHEN s.snoozed_until<=now() THEN s.snoozed_until ELSE s.reminded_at END) AS attention_at
 FROM inbox_item i
 LEFT JOIN inbox_snooze s ON s.workspace_id=i.workspace_id AND s.recipient_type=i.recipient_type AND s.recipient_id=i.recipient_id
  AND s.group_kind=CASE WHEN i.issue_id IS NULL THEN 'item' ELSE 'issue' END AND s.group_id=COALESCE(i.issue_id,i.id)
 LEFT JOIN issue iss ON iss.id=i.issue_id AND iss.workspace_id=i.workspace_id
 WHERE i.workspace_id=sqlc.arg(workspace_id)::uuid AND i.recipient_type='member' AND i.recipient_id=sqlc.arg(viewer_id)::uuid
  AND i.archived=false AND (s.snoozed_until IS NULL OR s.snoozed_until<=now()) AND (i.issue_id IS NULL OR iss.id IS NOT NULL)
 ORDER BY CASE WHEN i.issue_id IS NULL THEN 'item' ELSE 'issue' END,COALESCE(i.issue_id,i.id),i.created_at DESC,i.id DESC
)
SELECT count(*)::bigint AS active_count,count(*) FILTER (WHERE NOT effective_read)::bigint AS unread_count,
 (SELECT id FROM representatives WHERE NOT effective_read ORDER BY attention_at,id LIMIT 1)::uuid AS oldest_unread_id,
 (SELECT id FROM representatives ORDER BY attention_at DESC,id DESC LIMIT 1)::uuid AS newest_active_id
FROM representatives;

-- name: InboxEntryClock :one
SELECT now()::timestamptz;

-- name: GetInboxEntryItem :one
SELECT i.*,
       iss.status AS issue_status,
       iss.priority AS issue_priority,
       iss.creator_type AS issue_creator_type,
       iss.creator_id AS issue_creator_id,
       iss.assignee_type AS issue_assignee_type,
       iss.assignee_id AS issue_assignee_id,
       COALESCE(latest_task.status, '')::text AS issue_latest_task_status,
       CASE WHEN NOT i.archived AND s.snoozed_until<=now() THEN false ELSE i.read END::boolean AS effective_read,
       CASE WHEN i.archived THEN NULL::timestamptz ELSE s.snoozed_until END::timestamptz AS snoozed_until,
       COALESCE(s.revision,0)::bigint AS snooze_revision,
       CASE WHEN NOT i.archived AND s.snoozed_until<=now() THEN s.snoozed_until ELSE s.reminded_at END::timestamptz AS reminded_at,
       COALESCE(CASE WHEN NOT i.archived AND s.snoozed_until<=now() THEN 'due'::text ELSE s.reminder_reason END,'')::text AS reminder_reason,
       s.pinned_at,
       COALESCE(s.pin_revision,0)::bigint AS pin_revision,
       COALESCE(CASE WHEN i.archived THEN ''::text ELSE s.note END,'')::text AS snooze_note
FROM inbox_item i
LEFT JOIN issue iss ON iss.id = i.issue_id
LEFT JOIN LATERAL (
    SELECT atq.status
    FROM agent_task_queue atq
    WHERE atq.issue_id = i.issue_id
      AND atq.status NOT IN ('cancelled', 'deferred')
    ORDER BY atq.created_at DESC, atq.id DESC
    LIMIT 1
) latest_task ON TRUE
LEFT JOIN inbox_snooze s ON s.workspace_id=i.workspace_id
  AND s.recipient_type=i.recipient_type AND s.recipient_id=i.recipient_id
  AND s.group_kind=CASE WHEN i.issue_id IS NULL THEN 'item' ELSE 'issue' END
  AND s.group_id=COALESCE(i.issue_id,i.id)
WHERE i.id = sqlc.arg(item_id)::uuid AND i.workspace_id = sqlc.arg(workspace_id)::uuid AND i.recipient_type = 'member' AND i.recipient_id = sqlc.arg(viewer_id)::uuid AND i.archived = false
  AND (s.snoozed_until IS NULL OR s.snoozed_until<=now())
  AND (i.issue_id IS NULL OR iss.id IS NOT NULL)
ORDER BY GREATEST(COALESCE(s.reminded_at,s.snoozed_until,i.created_at),i.created_at) DESC, i.created_at DESC, i.id DESC;
