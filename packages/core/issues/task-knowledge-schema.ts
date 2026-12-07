import { z } from "zod";
import { KNOWLEDGE_SUMMARY_MAX_BYTES } from "../collaboration/knowledge-schema";
import { collaborationTextByteLength } from "../collaboration/text-limits";
import { positiveVersion } from "../collaboration/version";

const timestamp = z.iso.datetime({ offset: true });
const attempt = z.strictObject({
  sequence: z.number().int().min(1).max(32), authorized: z.literal(true), process_started: z.boolean(), session_observed: z.boolean(),
  outcome: z.enum(["open", "ended", "not_started", "unknown", "refused"]),
}).refine((v) => (!v.session_observed || v.process_started) && (v.outcome !== "not_started" || !v.process_started) && (v.outcome !== "ended" || v.process_started));
const entry = z.strictObject({
  candidate_id: z.uuid(), version: positiveVersion, summary: z.string().refine((value) => collaborationTextByteLength(value) <= KNOWLEDGE_SUMMARY_MAX_BYTES), target_label: z.enum(["project", "workspace"]),
  source_issue_id: z.uuid(), current_status: z.enum(["active", "withdrawn", "expired", "superseded", "paused_review"]),
});
const preparation = z.strictObject({
  claim_generation: positiveVersion, state: z.enum(["claimed", "prepared"]), prepared_at: timestamp.nullable(),
  entries_access: z.enum(["available", "restricted"]), entries: z.array(entry).max(32), attempts: z.array(attempt).max(32),
}).refine((v) => v.state === "claimed"
  ? v.prepared_at === null && v.entries_access === "available" && v.entries.length === 0 && v.attempts.length === 0
  : v.prepared_at !== null && (v.entries_access !== "restricted" || v.entries.length === 0))
  .refine((v) => v.attempts.every((a, i) => a.sequence === i + 1) && new Set(v.entries.map((e) => e.candidate_id)).size === v.entries.length);
export const TaskKnowledgePreparationSchema = z.strictObject({
  projection_version: z.literal(1), task_id: z.uuid(), projection_checked_at: timestamp, valid_until: timestamp, next_expiry_at: timestamp.nullable(),
  record_state: z.enum(["recorded", "not_recorded", "unavailable"]), preparations: z.array(preparation).max(32),
}).refine((v) => Date.parse(v.valid_until) > Date.parse(v.projection_checked_at) && Date.parse(v.valid_until) - Date.parse(v.projection_checked_at) <= 30_000 &&
  (v.next_expiry_at === null || Date.parse(v.valid_until) <= Date.parse(v.next_expiry_at)))
  .refine((v) => v.record_state === "recorded" ? v.preparations.length > 0 : v.preparations.length === 0 && v.next_expiry_at === null)
  .refine((v) => new Set(v.preparations.map((p) => p.claim_generation)).size === v.preparations.length);
export type TaskKnowledgePreparationView = z.infer<typeof TaskKnowledgePreparationSchema>;

export class TaskKnowledgeProtocolError extends Error {
  constructor() { super("Knowledge preparation response is unavailable"); this.name = "TaskKnowledgeProtocolError"; }
}
export function parseTaskKnowledgePreparation(value: unknown, taskId: string): TaskKnowledgePreparationView {
  const parsed = TaskKnowledgePreparationSchema.safeParse(value);
  if (!parsed.success || parsed.data.task_id !== taskId.toLowerCase()) throw new TaskKnowledgeProtocolError();
  return parsed.data;
}
