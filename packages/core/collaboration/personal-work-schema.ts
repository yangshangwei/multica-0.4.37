import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import { positiveVersion } from "./version";
import { collaborationTextByteLength as bytes } from "./text-limits";

const uuid = z.uuid().transform((value) => value.toLowerCase());
export const PersonalWorkTargetSchema = z.object({
  id: uuid, workspace_id: uuid, workspace_slug: z.string().min(1),
  identifier: z.string().min(1), title: z.string(), project_id: uuid.nullable().optional(),
});
export const PERSONAL_WORK_INPUTS_REFUSAL_CODES = ["source_unavailable", "project_unavailable", "stale_revision", "stale_authority", "active_duplicate_issue", "status_unavailable", "delivery_create_done_forbidden"] as const;
const receiptIdentity = { version: z.literal(1), issue_id: uuid, request_id: uuid };
export const PersonalWorkInputsReceiptSchema = z.discriminatedUnion("outcome", [
  z.strictObject({ ...receiptIdentity, outcome: z.literal("created"), code: z.literal("work_issue_created") }),
  z.strictObject({ ...receiptIdentity, outcome: z.literal("refused"), code: z.enum(PERSONAL_WORK_INPUTS_REFUSAL_CODES) }),
]);
const inputsFields = {
  personal_work_inputs_version: z.literal(1).optional().catch(undefined),
  inputs_receipt: PersonalWorkInputsReceiptSchema.optional(),
  input_summary: z.strictObject({ version: z.literal(1), project_id: uuid.nullable(),
    sources: z.array(z.strictObject({ kind: z.enum(["memory", "comment"]), version: positiveVersion })).max(32),
  }).optional(),
};
export const PersonalWorkIssueSchema = z.discriminatedUnion("state", [
  z.object({ personal_work_issue_version: z.literal(1), ...inputsFields, state: z.literal("create"), request_id: uuid.optional(), code: z.string().optional() }),
  z.object({ personal_work_issue_version: z.literal(1), ...inputsFields, state: z.literal("available"), request_id: uuid, work_issue: PersonalWorkTargetSchema }),
  z.object({ personal_work_issue_version: z.literal(1), ...inputsFields, state: z.literal("unavailable"), request_id: uuid }),
]).refine((value) => !value.inputs_receipt || value.personal_work_inputs_version === 1 && value.inputs_receipt.request_id === value.request_id &&
  (value.state === "create" ? value.inputs_receipt.outcome === "refused" && value.code === value.inputs_receipt.code : value.inputs_receipt.outcome === "created"));
export const PersonalWorkSourceSchema = z.object({
  personal_work_issue_version: z.literal(1), collaboration_issue_id: uuid, identifier: z.string().min(1),
}).nullable();
export const PersonalWorkCreationInputSchema = z.strictObject({
  request_id: uuid,
  expected_collaboration_revision: positiveVersion, expected_lifecycle_epoch: positiveVersion,
  expected_participant_epoch: positiveVersion, expected_account_epoch: positiveVersion,
  target_workspace_id: uuid, agent_id: uuid,
  title: z.string().trim().min(1).refine((value) => bytes(value) <= 1024, "Title exceeds 1024 UTF-8 bytes"),
  description: z.string().refine((value) => bytes(value) <= 1_048_576, "Description exceeds 1 MiB"),
  status: z.string().min(1), priority: z.string().min(1), allow_duplicate: z.boolean(),
}).refine((value) => bytes(JSON.stringify(value)) <= 2_097_152, "Request exceeds 2 MiB");
export const PersonalWorkSourceRefSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("memory"), version: positiveVersion, sha256: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ kind: z.literal("comment"), comment_id: uuid, version: positiveVersion, sha256: z.string().regex(/^[a-f0-9]{64}$/) }),
]);
export const PersonalWorkSourceRefsSchema = z.array(PersonalWorkSourceRefSchema).max(32).refine((sources) =>
  sources.filter((source) => source.kind === "memory").length <= 1 && new Set(sources.map((source) => source.kind === "memory" ? "memory" : source.comment_id)).size === sources.length,
"Sources must be unique, with at most one memory version");
export const PersonalWorkInputsCreationInputSchema = PersonalWorkCreationInputSchema.safeExtend({ project_id: uuid.nullable(), source_refs: PersonalWorkSourceRefsSchema });
export const PersonalWorkCreationWireInputSchema = z.union([PersonalWorkCreationInputSchema, PersonalWorkInputsCreationInputSchema]);
export type PersonalWorkIssue = z.infer<typeof PersonalWorkIssueSchema>;
export type PersonalWorkSource = NonNullable<z.infer<typeof PersonalWorkSourceSchema>>;
export type PersonalWorkCreationInput = z.infer<typeof PersonalWorkCreationInputSchema>;
export type PersonalWorkInputsCreationInput = z.infer<typeof PersonalWorkInputsCreationInputSchema>;
export type PersonalWorkCreationWireInput = z.infer<typeof PersonalWorkCreationWireInputSchema>;
export type PersonalWorkSourceRef = z.infer<typeof PersonalWorkSourceRefSchema>;
export type PersonalWorkInputsReceipt = z.infer<typeof PersonalWorkInputsReceiptSchema>;
/** Validate sealed outcomes independently of HTTP status and retain their exact identity. */
export function parsePersonalWorkInputsReceipt(value: unknown): PersonalWorkInputsReceipt | null {
  const parsed = PersonalWorkInputsReceiptSchema.safeParse(value); return parsed.success ? parsed.data : null;
}
export function validatePersonalWorkInputsResult(value: unknown, issueId: string, requestId: string): PersonalWorkIssue | null {
  const result = PersonalWorkIssueSchema.safeParse(value);
  return result.success && result.data.inputs_receipt?.issue_id === issueId.toLowerCase() && result.data.inputs_receipt.request_id === requestId.toLowerCase() ? result.data : null;
}
export function parsePersonalWorkIssue(value: unknown): PersonalWorkIssue | null {
  return parseWithFallback<PersonalWorkIssue | null>(value, PersonalWorkIssueSchema, null, { endpoint: "collaboration/my-work-issue", redact: true });
}
export function parsePersonalWorkSource(value: unknown): PersonalWorkSource | null {
  return parseWithFallback<PersonalWorkSource | null>(value, PersonalWorkSourceSchema, null, { endpoint: "issues/my-collaboration", redact: true });
}
