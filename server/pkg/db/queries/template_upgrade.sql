-- name: RecordTemplateUpgrade :one
INSERT INTO template_upgrade (workspace_id, actor_id, kind, target_id, template_key, action, before_content, after_digest, revision)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
RETURNING id, actor_id, kind, target_id, template_key, action, revision, created_at;

-- name: ListTemplateUpgrades :many
SELECT id, actor_id, kind, target_id, template_key, action, revision, created_at
FROM template_upgrade WHERE workspace_id=$1 ORDER BY created_at DESC, id DESC LIMIT 100;

-- name: GetTemplateUpgrade :one
SELECT before_content, after_digest FROM template_upgrade
WHERE workspace_id=$1 AND id=$2 AND kind=$3 AND target_id=$4 AND template_key=$5;

-- name: ListTemplateSkills :many
SELECT * FROM skill WHERE workspace_id=$1 AND plugin_installation_id IS NULL AND (
    name=ANY(sqlc.arg(names)::text[])
    OR config->'template_source'->>'name'=ANY(sqlc.arg(names)::text[])
    OR (config->'origin'->>'type'='builtin_role_skill' AND config->'origin'->>'name'=ANY(sqlc.arg(names)::text[]))
)
ORDER BY name;

-- name: LockTemplateAgents :many
SELECT id FROM agent WHERE workspace_id=$1 AND id=ANY(sqlc.arg(ids)::uuid[])
AND archived_at IS NULL AND kind='user' ORDER BY id FOR UPDATE;

-- name: LockTemplateSquads :many
SELECT id FROM squad WHERE workspace_id=$1 AND id=ANY(sqlc.arg(ids)::uuid[])
AND archived_at IS NULL ORDER BY id FOR UPDATE;

-- name: LockTemplateSkills :many
SELECT id FROM skill WHERE workspace_id=$1 AND id=ANY(sqlc.arg(ids)::uuid[])
ORDER BY id FOR UPDATE;

-- name: ListAppliedTemplateDigests :many
-- Creation provenance never moves. Recognize a prior official upgrade even
-- after a later release has changed the embedded defaults again.
SELECT DISTINCT ON (kind,target_id) kind,target_id,template_key,after_digest
FROM template_upgrade
WHERE workspace_id=$1 AND action='upgrade'
ORDER BY kind,target_id,created_at DESC,id DESC;
