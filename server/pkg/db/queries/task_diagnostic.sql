-- name: ListReadableTaskDiagnostics :many
-- Content-free summaries still require current source authority. Collaboration
-- sources use their dedicated reader and are deliberately omitted here.
SELECT task.id, task.failure_diagnostic, task.knowledge_context_version, task.knowledge_delivery
FROM agent_task_queue task
JOIN agent a ON a.id = task.agent_id AND a.kind = 'user'
JOIN member m ON m.workspace_id = a.workspace_id AND m.user_id = sqlc.arg(user_id)
WHERE task.id = ANY(sqlc.arg(task_ids)::uuid[])
  AND a.workspace_id = sqlc.arg(workspace_id)
  AND task.status = 'failed' AND task.failure_diagnostic IS NOT NULL
  AND (m.role IN ('owner', 'admin') OR a.owner_id = m.user_id OR
    (a.permission_mode = 'public_to' AND EXISTS (
      SELECT 1 FROM agent_invocation_target target WHERE target.agent_id = a.id
      AND (target.target_type = 'workspace' OR (target.target_type = 'member' AND target.target_id = m.user_id)))))
  AND (task.chat_session_id IS NULL OR EXISTS (
    SELECT 1 FROM chat_session cs WHERE cs.id = task.chat_session_id
      AND cs.workspace_id = a.workspace_id AND cs.creator_id = m.user_id AND cs.agent_id = a.id
      AND (cs.explicitly_created_at IS NOT NULL OR EXISTS (
        SELECT 1 FROM chat_message cm WHERE cm.chat_session_id = cs.id AND cm.message_kind != 'channel_command'))))
  AND (task.issue_id IS NULL OR EXISTS (
    SELECT 1 FROM issue i WHERE i.id = task.issue_id AND i.workspace_id = a.workspace_id
      AND NOT EXISTS (SELECT 1 FROM issue_collaboration ic WHERE ic.issue_id = i.id)))
  AND (task.autopilot_run_id IS NULL OR EXISTS (
    SELECT 1 FROM autopilot_run ar JOIN autopilot ap ON ap.id = ar.autopilot_id
    WHERE ar.id = task.autopilot_run_id AND ap.workspace_id = a.workspace_id))
  AND (task.issue_id IS NOT NULL OR task.chat_session_id IS NOT NULL OR task.autopilot_run_id IS NOT NULL OR
    (task.context->>'type' = 'quick_create' AND task.context->>'workspace_id' = a.workspace_id::text
      AND (COALESCE(task.context->>'source_context_id', '') = '' OR EXISTS (
        SELECT 1 FROM issue_source_context sc JOIN issue source ON source.id = sc.source_issue_id
        WHERE sc.id::text = task.context->>'source_context_id' AND sc.workspace_id = a.workspace_id
          AND source.workspace_id = a.workspace_id
          AND NOT EXISTS (SELECT 1 FROM issue_collaboration ic WHERE ic.issue_id = source.id)))));
