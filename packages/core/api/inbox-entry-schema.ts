import { z } from "zod";
import { parseWithFallback } from "./schema";
import { InboxItemListSchema } from "./schemas";
import { CollaborationNotificationSchema } from "../collaboration/content-schema";
import type { InboxItem } from "../types";
import { inboxEpochMicroseconds } from "../inbox/time-order";

const uuid = z.uuid().transform((value) => value.toLowerCase());
const timestamp = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative().safe();
const order = z.string().regex(/^(0|-?[1-9][0-9]{0,18})$/);
const item = InboxItemListSchema.element.extend({
  id: uuid, workspace_id: uuid, recipient_id: uuid, recipient_type: z.literal("member"),
  issue_id: uuid.nullable(), created_at: timestamp, details: z.object({ comment_id: uuid.optional() }).loose().nullable(),
  actor_type: z.enum(["member", "agent", "system"]).nullable(), actor_id: uuid.nullable(),
});
const workspaceCandidate = z.object({
  id: uuid, attention_at: timestamp, attention_order: order, workspace_id: uuid,
  group_kind: z.enum(["issue", "item"]), group_id: uuid, item,
}).refine((value) => value.id === value.item.id && value.workspace_id === value.item.workspace_id &&
  (value.group_kind === "issue" ? value.item.issue_id === value.group_id : value.item.issue_id === null && value.id === value.group_id))
  .refine((value) => !value.item.archived)
  .refine((value) => value.attention_order === inboxEpochMicroseconds(value.attention_at).toString() &&
    value.attention_order === [value.item.created_at, value.item.reminded_at].reduce((latest, instant) => {
      const next = inboxEpochMicroseconds(instant); return next > latest ? next : latest;
    }, inboxEpochMicroseconds(value.item.created_at)).toString());
const collaborationCandidate = z.object({
  id: uuid, attention_at: timestamp, attention_order: order, notification: CollaborationNotificationSchema,
}).refine((value) => value.notification.id === value.id && value.notification.archived_at === null)
  .refine((value) => value.notification.can_open || value.notification.issue_id === null)
  .refine((value) => value.attention_order === inboxEpochMicroseconds(value.attention_at).toString() &&
    value.attention_order === inboxEpochMicroseconds(value.notification.created_at).toString());
const schema = z.object({
  entry_version: z.literal(1), evaluated_at: timestamp,
  workspace: z.object({ status: z.enum(["ready", "not_applicable"]), workspace_id: uuid.nullable(), unread_count: count, active_count: count,
    oldest_unread: workspaceCandidate.nullable(), newest_active: workspaceCandidate.nullable() })
    .refine((value) => value.status === "ready" ? value.workspace_id !== null : value.workspace_id === null && value.unread_count === 0 && value.active_count === 0 && value.oldest_unread === null && value.newest_active === null)
    .refine((value) => value.unread_count <= value.active_count && (value.unread_count > 0) === (value.oldest_unread !== null) && (value.active_count > 0) === (value.newest_active !== null))
    .refine((value) => value.oldest_unread === null || value.oldest_unread.item.read === false)
    .refine((value) => [value.oldest_unread, value.newest_active].every((candidate) => candidate === null || candidate.workspace_id === value.workspace_id)),
  collaboration: z.object({ status: z.literal("ready"), unread_count: count, active_count: count,
    oldest_unread: collaborationCandidate.nullable(), newest_active: collaborationCandidate.nullable() })
    .refine((value) => value.unread_count <= value.active_count && (value.unread_count > 0) === (value.oldest_unread !== null) && (value.active_count > 0) === (value.newest_active !== null))
    .refine((value) => value.oldest_unread === null || value.oldest_unread.notification.read_at === null),
}).refine((value) => [value.workspace.oldest_unread, value.workspace.newest_active].every((candidate) =>
  !candidate?.item.snoozed_until || inboxEpochMicroseconds(candidate.item.snoozed_until) <= inboxEpochMicroseconds(value.evaluated_at)));

export type WorkspaceInboxCandidate = Omit<z.infer<typeof workspaceCandidate>, "item"> & { item: InboxItem };
export type CollaborationInboxCandidate = z.infer<typeof collaborationCandidate>;
export type InboxEntry = Omit<z.infer<typeof schema>, "workspace"> & {
  workspace: Omit<z.infer<typeof schema>["workspace"], "oldest_unread" | "newest_active"> & {
    oldest_unread: WorkspaceInboxCandidate | null; newest_active: WorkspaceInboxCandidate | null;
  };
};

/** New capability fields fail closed. A null boundary is never a zero count. */
export function parseInboxEntryResponse(value: unknown, workspaceId?: string | null): InboxEntry | null {
  const requested = workspaceId?.toLowerCase() ?? null;
  const exact = schema.refine((entry) => entry.workspace.workspace_id === requested &&
    entry.workspace.status === (requested === null ? "not_applicable" : "ready"));
  return parseWithFallback<InboxEntry | null>(value, exact, null, { endpoint: "inbox entry", redact: true });
}
