CREATE TABLE template_upgrade (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('agent','squad','skill')),
    target_id uuid NOT NULL,
    template_key text NOT NULL,
    action text NOT NULL CHECK (action IN ('upgrade','merge','rollback')),
    before_content jsonb NOT NULL,
    after_digest text NOT NULL,
    revision text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
