import { z } from "zod";
import { ChatSessionSchema, CommentSchema, CreateIssueResponseSchema, SendChatMessageResponseSchema, IssueSchema } from "./schemas";

const uuid = z.string().uuid().refine((value) => value !== "00000000-0000-0000-0000-000000000000");
const timestamp = z.string().datetime({ offset: true });
export const CommentRequestKeySchema = uuid.regex(/^[0-9a-f-]{36}$/);

const RuntimeObservationSchema = z.object({
  status: z.string().min(1),
  observed_at: timestamp,
}).loose();

export const ConfirmedCommentTriggerOutcomeSchema = z.object({
  target_type: z.string().min(1),
  target_id: uuid,
  status: z.string().min(1),
  reason_code: z.string(),
  task_id: uuid.optional(),
  executing_agent_id: uuid.optional(),
  executing_squad_id: uuid.optional(),
  runtime_observation: RuntimeObservationSchema.optional(),
}).loose();

const ReceiptTargetSchema = ConfirmedCommentTriggerOutcomeSchema.refine((target) =>
  !["queued", "coalesced", "deferred"].includes(target.status) ||
  (!!target.task_id && !!target.executing_agent_id),
{ message: "Admission requires its original task and executing agent" });

export const CommentDelegationReceiptSchema = z.object({
  key: CommentRequestKeySchema,
  // Unknown future states remain unknown to consumers; they are not success.
  state: z.string().min(1),
  comment_id: uuid,
  targets: z.array(ReceiptTargetSchema),
}).loose().refine((receipt) => new Set(receipt.targets.map((target) =>
  `${target.target_type}:${target.target_id}`)).size === receipt.targets.length,
{ message: "Duplicate receipt target" });

export const CommentWriteIdentitySchema = z.object({
  id: uuid,
  issue_id: uuid,
  content: z.string(),
  type: z.string(),
  parent_id: uuid.nullable(),
});

export const ConfirmedCommentWriteSchema = CommentSchema.extend({
  ...CommentWriteIdentitySchema.shape,
  created_at: timestamp,
  updated_at: timestamp,
  issue_revision: z.number().int().positive().optional(),
  trigger_outcomes: z.array(ConfirmedCommentTriggerOutcomeSchema).optional(),
  delegation_receipt: CommentDelegationReceiptSchema.optional(),
}).refine((comment) => !comment.delegation_receipt || comment.delegation_receipt.comment_id === comment.id,
{ message: "Receipt belongs to a different comment" }).refine((comment) => {
  const receipt = comment.delegation_receipt;
  const outcomes = comment.trigger_outcomes;
  if (!receipt || !outcomes) return true;
  return receipt.targets.length === outcomes.length && receipt.targets.every((target) => {
    const out = outcomes.find((item) => item.target_type === target.target_type && item.target_id === target.target_id);
    return out && out.status === target.status && out.reason_code === target.reason_code &&
      out.task_id === target.task_id && out.executing_agent_id === target.executing_agent_id &&
      out.executing_squad_id === target.executing_squad_id &&
      out.runtime_observation?.status === target.runtime_observation?.status &&
      out.runtime_observation?.observed_at === target.runtime_observation?.observed_at;
  });
}, { message: "Comment outcomes contradict the original receipt" });

export const ConfirmedCommentTriggerPreviewSchema = z.object({
  agents: z.array(z.object({
    id: uuid,
    name: z.string(),
    avatar_url: z.string().optional(),
    source: z.string().min(1),
    reason: z.string(),
  }).loose()),
  blocked: z.array(ConfirmedCommentTriggerOutcomeSchema).optional(),
}).loose().refine((preview) => new Set(preview.agents.map((agent) => agent.id)).size === preview.agents.length,
{ message: "Duplicate preview agent" });

export const IssueWriteIdentitySchema = z.object({ id: uuid, workspace_id: uuid });
export const ConfirmedIssueCreateSchema = CreateIssueResponseSchema.extend(IssueWriteIdentitySchema.shape);
export const ChatSessionWriteIdentitySchema = z.object({ id: uuid, workspace_id: uuid, agent_id: uuid });
export const ChatSendIdentitySchema = z.object({ message_id: uuid, task_id: uuid });

export const ConfirmedChatSessionCreateSchema = ChatSessionSchema.and(z.object({
  id: uuid,
  workspace_id: uuid,
  agent_id: uuid,
  creator_id: uuid,
  status: z.string().min(1),
  created_at: timestamp,
  updated_at: timestamp,
}));

export const ConfirmedChatSendSchema = SendChatMessageResponseSchema.and(z.object({
  message_id: uuid,
  task_id: uuid,
  created_at: timestamp,
  queued: z.boolean().optional(),
}));

export const ConfirmedIssueCandidatesSchema = z.object({ issues: z.array(IssueSchema), total: z.number().int().nonnegative() }).loose();
