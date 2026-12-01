import { z } from "zod";
import { nonnegativeVersion, positiveVersion } from "./version";

const uuid = z.string().uuid().transform((value) => value.toLowerCase());
const timestamp = z.string().datetime({ offset: true }).nullable();
const disposition = z.enum(["stopped", "cancelled"]).nullable();
export const COLLABORATION_EXECUTION_VIEW_VERSION = 6;
export const CollaborationExecutionViewVersionSchema = z.literal(COLLABORATION_EXECUTION_VIEW_VERSION);
export const CollaborationTargetHoldReasonSchema = z.enum(["initial", "grant_required", "config_invalid", "switch_hold"]);
export const CollaborationExecutionModeSchema = z.enum(["linux_pid_namespace_v1", "host_process_supervision_v1"]);
export const CollaborationDescendantCleanupSchema = z.object({
  state: z.enum(["tracked_scope_complete", "best_effort", "unverified"]),
  scope: z.enum(["process_group", "windows_job", "direct_process", "remote_session", "mixed"]),
  attempted: z.boolean(),
}).refine((value) => value.state !== "best_effort" || value.attempted);

const runBase = z.object({
  id: uuid,
  command_id: uuid,
  target_id: uuid,
  group_id: uuid,
  channel_id: uuid,
  batch_id: uuid,
  parent_run_id: uuid.nullable(),
  step_key: z.string().min(1).max(128),
  step_kind: z.enum(["agent", "leader", "member", "continuation"]),
  agent_id: uuid,
  target_epoch: positiveVersion,
  config_version: positiveVersion,
  progress_state: z.enum(["prepared", "dispatched", "preparing", "launch_authorized", "running", "ending", "settled"]),
  proof_state: z.enum(["unknown", "never_launched_proven", "never_started_proven", "exited_proven"]),
  business_outcome: z.enum(["success", "failure"]).nullable(),
  forced_disposition: disposition,
  recording_incomplete: z.boolean(),
  settled_at: timestamp,
  // Additive shared-context facts, absent for runs before the feature. They are
  // display-only: an unknown support value or malformed fact is dropped.
  memory: z.object({
    support: z.enum(["supported", "unsupported"]),
    base_version: nonnegativeVersion.nullable(),
    written_version: positiveVersion.nullable(),
  }).optional().catch(undefined),
});

// Explicitly exclude v6 markers from the legacy branch. Otherwise a malformed
// host observation could pass a union by having its mode fields stripped.
const legacyRun = runBase.extend({
  execution_mode: z.never().optional(),
  descendant_cleanup: z.never().optional(),
  launch_count: z.never().optional(),
});
const modeRun = runBase.extend({
  execution_mode: CollaborationExecutionModeSchema,
  proof_state: z.enum(["unknown", "never_launched_proven", "never_started_proven", "exited_proven", "host_exit_observed"]),
  descendant_cleanup: CollaborationDescendantCleanupSchema.nullable(),
  launch_count: nonnegativeVersion,
}).refine((value) => {
  if (value.execution_mode === "linux_pid_namespace_v1") return value.proof_state !== "host_exit_observed" && value.descendant_cleanup === null;
  if (value.proof_state === "exited_proven") return false;
  return value.proof_state !== "host_exit_observed" || value.launch_count !== "0" && value.descendant_cleanup !== null;
}, "Termination evidence must match the fixed execution mode");
const run = z.union([modeRun, legacyRun]);

/** Historical run facts remain readable as knowledge sources. */
export type CollaborationExecutionRun = z.infer<typeof run>;
export const CollaborationExecutionRunSchema = run;
