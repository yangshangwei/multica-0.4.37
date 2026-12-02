CREATE TABLE collaboration_work_issue (
    collaboration_issue_id uuid NOT NULL,
    source_workspace_id uuid NOT NULL,
    actor_user_id uuid NOT NULL,
    target_workspace_id uuid NOT NULL,
    work_issue_id uuid NOT NULL,
    request_id text NOT NULL,
    payload_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
