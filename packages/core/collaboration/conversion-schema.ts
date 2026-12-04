import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import { TriageSettingsSchema } from "../api/triage-schemas";
import { CollaborationAccountSummarySchema, CollaborationSourceStructureSchema } from "./schema";
import { CollaborationCreationOptionsSchema } from "./creation-schema";
import { positiveVersion } from "./version";

const uuid = z.uuid().transform(value => value.toLowerCase());
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const token = z.string().min(1);
const instant = z.iso.datetime({ offset: true });
const mode = z.enum(["convert", "accept_and_convert"]);
export const ConversionKindSchema = z.enum(["preparation_create", "preparation_advance", "preparation_cancel", "conversion_commit"]);
const preparationState = z.enum(["preparing", "ready", "stale", "blocked", "cancelled", "consumed"]);
const identity = { protocol_version: z.literal(1), actor_user_id: uuid, source_workspace_id: uuid, issue_id: uuid };
const operationIdentity = { ...identity, request_id: uuid };
const origin = z.strictObject({ type: z.enum(["member", "agent", "system"]), id: uuid, name: z.string().nullable(), avatar_url: z.string().nullable() });
const uniqueIDs = z.array(uuid).refine(ids => new Set(ids).size === ids.length);
const acceptanceShape = {
  status: z.string().min(1), priority: z.enum(["none", "low", "medium", "high", "urgent"]),
  project_id: uuid.nullable(), label_ids: uniqueIDs, start_date: z.iso.date().nullable(), due_date: z.iso.date().nullable(),
  current_iteration_id: uuid.nullable(), expected_iteration_revision: positiveVersion.optional(),
};
function validAcceptance(value: { current_iteration_id?: string | null; expected_iteration_revision?: string; start_date?: string | null; due_date?: string | null }) {
  return Boolean(value.current_iteration_id) === (value.expected_iteration_revision !== undefined) &&
    !(value.start_date && value.due_date && value.start_date > value.due_date);
}
export const ConversionAcceptanceValuesSchema = z.strictObject(acceptanceShape).refine(validAcceptance);
export const ConversionAcceptancePatchSchema = z.strictObject(acceptanceShape).partial().refine(validAcceptance);
export const ConversionCommitInputSchema = z.strictObject({
  protocol_version: z.literal(1), mode, expected_issue_revision: positiveVersion, preparation_id: uuid,
  expected_preparation_revision: positiveVersion, confirmed_snapshot_token: token, share_scope: z.literal("whole_task"),
  sharing_confirmed: z.literal(true), handler_user_id: uuid, acceptance_fields: ConversionAcceptancePatchSchema.optional(),
}).refine(value => (value.mode === "accept_and_convert") === (value.acceptance_fields !== undefined));
export const ConversionCreateInputSchema = z.strictObject({ expected_issue_revision: positiveVersion, snapshot_token: token });
export const ConversionAdvanceInputSchema = z.strictObject({ expected_preparation_revision: positiveVersion });
const totals = z.strictObject({ description: z.literal(1), comments: count, files: count, child_summaries: count, file_bytes: count });
const blocker = z.enum(["collaboration_unavailable", "triage_review_required", "conversion_state_unsupported", "issue_already_collaboration", "conversion_execution_pending", "conversion_unavailable", "attachment_unavailable"]);
export const ConversionOptionsSchema = z.strictObject({
  ...identity, conversion_version: z.literal(1), human_delivery_version: z.literal(1),
  source: z.strictObject({ id: uuid, name: z.string(), slug: z.string().min(1) }), expected_issue_revision: positiveVersion,
  admission_status: z.enum(["pending", "accepted", "not_required", "rejected", "duplicate"]), status: z.string().min(1),
  status_category: z.enum(["backlog", "todo", "in_progress", "in_review", "blocked", "done", "cancelled"]),
  eligible: z.boolean(), mode: mode.nullable(), blockers: z.array(blocker).max(7), snapshot_token: token.nullable(), snapshot_expires_at: instant.nullable(),
  original_creator: origin.refine(value => value.type !== "system"), initiator: CollaborationAccountSummarySchema,
  source_structure: CollaborationSourceStructureSchema, material_totals: totals.nullable(),
  acceptance_context: z.strictObject({ settings: TriageSettingsSchema, fields: CollaborationCreationOptionsSchema.in.shape.fields.unwrap(), defaults: ConversionAcceptanceValuesSchema }).nullable(),
}).refine(v => v.source.id === v.source_workspace_id && v.initiator.user_id === v.actor_user_id && v.initiator.external === false &&
  v.expected_issue_revision === v.source_structure.issue_revision && new Set(v.blockers).size === v.blockers.length &&
  (v.eligible ? v.blockers.length === 0 && v.snapshot_token !== null && v.snapshot_expires_at !== null && v.material_totals !== null && v.mode !== null
    : v.blockers.length > 0 && v.snapshot_token === null && v.snapshot_expires_at === null && v.material_totals === null) &&
  (v.acceptance_context !== null) === (v.eligible && v.mode === "accept_and_convert") &&
  v.mode === (v.admission_status === "pending" ? "accept_and_convert" : ["accepted", "not_required"].includes(v.admission_status) ? "convert" : null))
  .refine(v => !v.acceptance_context || v.acceptance_context.fields.statuses.every(s => ["backlog", "todo"].includes(s.category)) &&
    v.acceptance_context.fields.default_status === v.acceptance_context.settings.acceptance_status);

const fileFailure = z.enum(["source_unavailable", "source_unowned", "file_too_large", "length_mismatch", "checksum_mismatch", "source_changed", "storage_unavailable"]);
const preparedFile = z.strictObject({ state: z.enum(["pending", "prepared", "blocked"]), failure_code: fileFailure.nullable(), content_path: token.nullable() })
  .refine(v => v.state === "prepared" ? v.failure_code === null && v.content_path !== null : v.content_path === null && (v.state === "blocked" ? v.failure_code !== null : v.failure_code === null));
export const ConversionFileSchema = z.strictObject({ source_attachment_id: uuid, filename: z.string(), content_type: z.string(), size_bytes: count,
  original_uploader: origin, original_created_at: instant,
  references: z.array(z.strictObject({ kind: z.enum(["issue", "comment"]), id: uuid })).refine(refs => new Set(refs.map(r => `${r.kind}:${r.id}`)).size === refs.length),
  prepared: preparedFile.nullable(),
});
const comment = z.strictObject({ id: uuid, revision: positiveVersion, author: origin.extend({ type: z.enum(["member", "agent", "system", "plugin"]) }), content: z.string(), type: z.enum(["comment", "status_change", "progress_update", "system"]), parent_id: uuid.nullable(), created_at: instant, updated_at: instant, attachment_ids: uniqueIDs });
export const ConversionSectionSchema = z.enum(["description", "comments", "files", "child_summaries"]);
const pageBase = { ...identity, snapshot_token: token, total: count, next_cursor: token.nullable(), complete: z.boolean() };
export const ConversionMaterialsPageSchema = z.discriminatedUnion("section", [
  z.strictObject({ ...pageBase, section: z.literal("description"), items: z.array(z.strictObject({ issue_id: uuid, title: z.string(), description: z.string() })).length(1), total: z.literal(1) }),
  z.strictObject({ ...pageBase, section: z.literal("comments"), items: z.array(comment).max(100) }),
  z.strictObject({ ...pageBase, section: z.literal("files"), items: z.array(ConversionFileSchema).max(100) }),
  z.strictObject({ ...pageBase, section: z.literal("child_summaries"), items: z.array(z.strictObject({ id: uuid, identifier: z.string().min(1), title: z.string(), can_open: z.literal(false) })).max(100) }),
]).refine(v => v.complete === (v.next_cursor === null) && v.items.length <= v.total &&
  (v.section !== "description" || v.items[0]?.issue_id === v.issue_id));
export const ConversionPreparationSchema = z.strictObject({ ...identity, preparation_id: uuid, preparation_revision: positiveVersion, state: preparationState,
  expected_issue_revision: positiveVersion, source_snapshot_token: token, expires_at: instant, material_totals: totals,
  prepared_files: count, blocked_files: count, pending_files: count, prepared_bytes: count, confirmed_snapshot_token: token.nullable(), active_operation_request_id: uuid.nullable(),
  reason_code: z.enum(["preparation_stale", "preparation_expired", "attachment_unavailable", "preparation_cancelled", "preparation_consumed"]).nullable(),
}).refine(v => v.prepared_files + v.blocked_files + v.pending_files === v.material_totals.files &&
  (v.state === "ready" ? v.prepared_files === v.material_totals.files && v.confirmed_snapshot_token !== null && v.active_operation_request_id === null : v.confirmed_snapshot_token === null));
export const ConversionPreparationFilesSchema = z.strictObject({ ...identity, preparation_id: uuid, preparation_revision: positiveVersion, total: count,
  items: z.array(ConversionFileSchema.refine(v => v.prepared !== null)).max(100), next_cursor: token.nullable(), complete: z.boolean(),
}).refine(v => v.complete === (v.next_cursor === null) && v.items.length <= v.total);

const rejectionCode = z.enum(["invalid_request", "revision_conflict", "preparation_stale", "preparation_expired", "preparation_not_ready", "preparation_cancelled", "preparation_consumed", "preparation_operation_pending", "attachment_unavailable", "triage_review_required", "conversion_state_unsupported", "issue_already_collaboration", "conversion_execution_pending", "conversion_unavailable", "recipient_unavailable", "authorization_changed"]);
const fieldError = z.strictObject({ field: z.enum(["acceptance_fields.status", "acceptance_fields.priority", "acceptance_fields.project_id", "acceptance_fields.label_ids", "acceptance_fields.start_date", "acceptance_fields.due_date", "acceptance_fields.current_iteration_id", "acceptance_fields.expected_iteration_revision", "handler_user_id"]), code: z.enum(["required", "invalid", "unavailable", "revision_conflict", "date_order"]) });
const rejected = { ...operationIdentity, outcome: z.literal("rejected"), code: rejectionCode, field_errors: z.array(fieldError).max(20).refine(items => new Set(items.map(i => `${i.field}:${i.code}`)).size === items.length) };
const prepared = { ...operationIdentity, preparation_id: uuid, preparation_revision: positiveVersion, preparation_state: z.enum(["preparing", "ready"]) };
export const ConversionResultSchema = z.union([
  z.strictObject({ ...prepared, operation_kind: z.literal("preparation_create"), outcome: z.literal("preparation_created"), code: z.literal("preparation_created") }),
  z.strictObject({ ...prepared, operation_kind: z.literal("preparation_advance"), outcome: z.literal("preparation_advanced"), code: z.literal("preparation_advanced") }),
  z.strictObject({ ...prepared, operation_kind: z.literal("preparation_cancel"), preparation_state: z.literal("cancelled"), outcome: z.literal("preparation_cancelled"), code: z.literal("preparation_cancelled") }),
  z.strictObject({ ...operationIdentity, operation_kind: z.literal("conversion_commit"), outcome: z.literal("converted"), code: z.literal("issue_converted"), mode, preparation_id: uuid, event_id: uuid, event_seq: positiveVersion, issue_revision: positiveVersion, collaboration_revision: positiveVersion }),
  z.strictObject({ ...rejected, operation_kind: z.literal("preparation_create") }),
  z.strictObject({ ...rejected, operation_kind: z.enum(["preparation_advance", "preparation_cancel"]), preparation_id: uuid }),
  z.strictObject({ ...rejected, operation_kind: z.literal("conversion_commit"), preparation_id: uuid, mode }),
  z.strictObject({ ...operationIdentity, code: z.literal("operation_incomplete"), operation_kind: z.literal("preparation_create") }),
  z.strictObject({ ...operationIdentity, code: z.literal("operation_incomplete"), operation_kind: z.enum(["preparation_advance", "preparation_cancel", "conversion_commit"]), preparation_id: uuid }),
  z.strictObject({ ...operationIdentity, code: z.literal("operation_not_found") }),
]);
export type ConversionOptions = z.infer<typeof ConversionOptionsSchema>;
export type ConversionMaterialsPage = z.infer<typeof ConversionMaterialsPageSchema>;
export type ConversionPreparation = z.infer<typeof ConversionPreparationSchema>;
export type ConversionPreparationFiles = z.infer<typeof ConversionPreparationFilesSchema>;
export type ConversionResult = z.infer<typeof ConversionResultSchema>;
export type ConversionCommitInput = z.infer<typeof ConversionCommitInputSchema>;
export type ConversionAcceptanceValues = z.infer<typeof ConversionAcceptanceValuesSchema>;
export type ConversionSection = z.infer<typeof ConversionSectionSchema>;
export type ConversionCreateInput = z.infer<typeof ConversionCreateInputSchema>;
export type ConversionAdvanceInput = z.infer<typeof ConversionAdvanceInputSchema>;
export const parseConversionOptions = (data: unknown) => parseWithFallback<ConversionOptions | null>(data, ConversionOptionsSchema, null, { endpoint: "conversion options", redact: true });
export const parseConversionMaterialsPage = (data: unknown) => parseWithFallback<ConversionMaterialsPage | null>(data, ConversionMaterialsPageSchema, null, { endpoint: "conversion materials", redact: true });
export const parseConversionPreparation = (data: unknown) => parseWithFallback<ConversionPreparation | null>(data, ConversionPreparationSchema, null, { endpoint: "conversion preparation", redact: true });
export const parseConversionPreparationFiles = (data: unknown) => parseWithFallback<ConversionPreparationFiles | null>(data, ConversionPreparationFilesSchema, null, { endpoint: "conversion preparation files", redact: true });
export const parseConversionResult = (data: unknown) => parseWithFallback<ConversionResult | null>(data, ConversionResultSchema, null, { endpoint: "conversion result", redact: true });

export const ConversionRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("preparation_create"), input: ConversionCreateInputSchema }),
  z.strictObject({ kind: z.enum(["preparation_advance", "preparation_cancel"]), preparationId: uuid, input: ConversionAdvanceInputSchema }),
  z.strictObject({ kind: z.literal("conversion_commit"), preparationId: uuid, input: ConversionCommitInputSchema }),
]).refine(v => v.kind !== "conversion_commit" || v.preparationId === v.input.preparation_id);
export type ConversionRequest = z.infer<typeof ConversionRequestSchema>;
