-- name: IsConversionReservedDraft :one
SELECT EXISTS (SELECT 1 FROM collaboration_conversion_file WHERE draft_id = $1)::boolean;

-- name: IsConversionReservedAttachment :one
SELECT EXISTS (SELECT 1 FROM collaboration_conversion_file f
 JOIN collaboration_conversion_preparation p ON p.id=f.preparation_id
 WHERE f.target_attachment_id=$1 AND p.state <> 'consumed')::boolean;

-- name: ListConversionImportedFiles :many
SELECT f.target_attachment_id, f.source_attachment_id, p.snapshot
FROM collaboration_conversion_file f
JOIN collaboration_conversion_preparation p ON p.id=f.preparation_id
WHERE p.issue_id=$1 AND p.state='consumed' AND f.state='prepared'
ORDER BY f.ordinal;
