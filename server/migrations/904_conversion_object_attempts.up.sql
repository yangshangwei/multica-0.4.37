ALTER TABLE collaboration_conversion_file ADD COLUMN attempt_generation bigint NOT NULL DEFAULT 0;
CREATE TABLE collaboration_conversion_object_attempt (
 preparation_id uuid NOT NULL, source_attachment_id uuid NOT NULL, generation bigint NOT NULL,
 target_attachment_id uuid NOT NULL, storage_key text NOT NULL, cleaned_at timestamptz
);
