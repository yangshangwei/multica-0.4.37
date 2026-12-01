import { z } from "zod";
import { parseWithFallback } from "../api/schema";

// Read-only historical refusal facts; managed collaboration stage writers are retired.
const stageId = z.uuid().transform((value) => value.toLowerCase()).refine((value) => value !== "00000000-0000-0000-0000-000000000000");
/** A server enum that may grow: an unfamiliar string is `unknown`, a non-string is malformed. */
function openEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z.string().transform((value): T[number] | "unknown" => (values as readonly string[]).includes(value) ? value as T[number] : "unknown");
}

export const COLLABORATION_STAGES = ["development", "code_review", "qa", "release", "verification"] as const;
const blockerCodes = ["stage_roles_unconfigured", "stage_scope_unconfirmed", "stage_not_reached", "stage_code_candidate_missing", "stage_candidate_stale",
  "stage_pull_request_unavailable", "stage_head_changed", "stage_trust_changed", "stage_ci_missing", "stage_ci_failed", "stage_ci_stale", "stage_ci_unsupported",
  "stage_code_review_missing", "stage_qa_missing", "stage_release_approval_missing", "stage_test_report_unusable", "stage_execution_fact_missing",
  "stage_decision_expired", "stage_decision_revoked", "stage_signer_changed", "stage_roles_changed", "stage_policy_changed", "stage_evidence_changed",
  "stage_evidence_unavailable", "stage_submission_unbound", "stage_execution_unavailable", "stage_execution_target_changed", "stage_execution_pending",
  "stage_execution_conflict", "stage_rollback_observation_unavailable", "stage_rollback_observation_changed"] as const;
export const CollaborationStageBlockerSchema = z.strictObject({
  code: openEnum(blockerCodes), stage: openEnum(COLLABORATION_STAGES), candidate_id: stageId.optional(), decision_id: stageId.optional(), child_issue_id: stageId.optional(),
}).refine((v) => v.code !== "stage_evidence_unavailable" || v.candidate_id === undefined && v.decision_id === undefined && v.child_issue_id === undefined, "Unavailable evidence is anonymous");
export type CollaborationStageBlocker = z.infer<typeof CollaborationStageBlockerSchema>;
const blockersSchema = z.array(CollaborationStageBlockerSchema).max(32);
export function parseCollaborationStageBlockers(data: unknown): CollaborationStageBlocker[] | null {
  return parseWithFallback<CollaborationStageBlocker[] | null>(data, blockersSchema, null, { endpoint: "stage blockers", redact: true });
}

export const CollaborationStageRefusalFieldsSchema = z.object({
  stage_blockers: blockersSchema.min(1).optional(), stage_blockers_truncated: z.boolean().optional(),
});
/** Shared by stage, ordinary collaboration and administration boundaries. */
export function parseCollaborationStageRefusalFields(body: unknown, code: string): { blockers?: CollaborationStageBlocker[]; blockersTruncated?: boolean } | null {
  const parsed = CollaborationStageRefusalFieldsSchema.safeParse(body);
  if (!parsed.success) return null;
  const { stage_blockers, stage_blockers_truncated } = parsed.data;
  if (code !== "stage_incomplete") return stage_blockers === undefined && stage_blockers_truncated === undefined ? {} : null;
  return stage_blockers !== undefined && stage_blockers_truncated !== undefined ? { blockers: stage_blockers, blockersTruncated: stage_blockers_truncated } : null;
}
/** An invalid stage payload is unavailable, never an absent legacy operation. */
export function hasCollaborationStageRefusalData(body: unknown): boolean {
  return typeof body === "object" && body !== null && (Object.hasOwn(body, "stage_blockers") || Object.hasOwn(body, "stage_blockers_truncated") ||
    Object.hasOwn(body, "stage_confirmation") || "code" in body && (body.code === "stage_incomplete" || body.code === "stage_policy_exit_required"));
}

/** Safe machine code from historical or ordinary completion errors. */
export function collaborationStageErrorCode(body: unknown): string | null {
  const parsed = z.object({ code: z.string().min(1).max(128).regex(/^[a-z0-9_]+$/) }).safeParse(body);
  return parsed.success ? parsed.data.code : null;
}
