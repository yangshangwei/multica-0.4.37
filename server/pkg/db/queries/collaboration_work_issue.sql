-- name: GetCollaborationWorkIssue :one
SELECT * FROM collaboration_work_issue WHERE collaboration_issue_id=$1 AND actor_user_id=$2;

-- name: GetWorkIssueCollaboration :one
SELECT * FROM collaboration_work_issue WHERE target_workspace_id=$1 AND work_issue_id=$2 AND actor_user_id=$3;

-- name: CreateCollaborationWorkIssue :one
INSERT INTO collaboration_work_issue (collaboration_issue_id,source_workspace_id,actor_user_id,target_workspace_id,work_issue_id,request_id,payload_hash,input_snapshot)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *;
