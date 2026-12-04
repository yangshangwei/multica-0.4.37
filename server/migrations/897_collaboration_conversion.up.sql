-- Conversion state is deliberately independent of the original issue lifetime.
-- Retained receipts must remain recoverable after source access or issue loss.
CREATE TABLE collaboration_conversion_operation (
 actor_user_id uuid NOT NULL, source_workspace_id uuid NOT NULL, issue_id uuid NOT NULL,
 request_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('preparation_create','preparation_advance','preparation_cancel','conversion_commit')),
 preparation_id uuid, input_hash text NOT NULL, input jsonb NOT NULL,
 result jsonb, result_status integer, batch_ids uuid[] NOT NULL DEFAULT '{}',
 lease_generation bigint NOT NULL DEFAULT 0, lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), completed_at timestamptz,
 CHECK((result IS NULL) = (completed_at IS NULL))
);
CREATE TABLE collaboration_conversion_preparation (
 id uuid NOT NULL, actor_user_id uuid NOT NULL, source_workspace_id uuid NOT NULL, issue_id uuid NOT NULL,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision > 0), state text NOT NULL CHECK(state IN ('preparing','ready','stale','blocked','cancelled','consumed')),
 source_token text NOT NULL, confirmed_token text, snapshot jsonb NOT NULL, digest text NOT NULL,
 expires_at timestamptz NOT NULL, reason_code text, active_request_id uuid,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE collaboration_conversion_file (
 preparation_id uuid NOT NULL, source_attachment_id uuid NOT NULL, ordinal integer NOT NULL,
 draft_id uuid NOT NULL, target_attachment_id uuid NOT NULL, upload_request_id uuid NOT NULL,
 storage_key text NOT NULL, encryption_key bytea NOT NULL, sha256 text,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','prepared','blocked','cleaning','cleaned')),
 failure_code text, cleaned_at timestamptz
);
