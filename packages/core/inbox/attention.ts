import type { InboxItem, IssueStatusCategory } from "../types";

export type InboxAttentionPriority = "blocked" | "waiting";

/** The current reason a person should act on this inbox row now. */
export interface InboxAttention {
  priority: InboxAttentionPriority;
  reason: "blocked" | "failed" | "quick_create" | "follow_up" | "review";
}

/** Custom statuses share the built-in workflow semantics while their catalog loads. */
export function resolveInboxStatusCategory(status: string | null, entryCategory: string | null | undefined): IssueStatusCategory | null {
  if (status === null) return null;
  if (entryCategory) return entryCategory as IssueStatusCategory;
  const aliases: Record<string, IssueStatusCategory> = {
    blocked: "blocked",
    waiting: "blocked",
    human_review: "in_review",
    review: "in_review",
    qa: "in_review",
  };
  if (aliases[status]) return aliases[status];
  const builtInCategories: readonly IssueStatusCategory[] = [
    "backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled",
  ];
  return builtInCategories.includes(status as IssueStatusCategory) ? status as IssueStatusCategory : null;
}

/**
 * Whether the inbox recipient is responsible for acting on this issue
 * (creator, assignee, or directly requested via mention/review/assignment).
 *
 * When an older backend omits the ownership projections (`undefined`), default
 * to true so rolling deploys never silently drop actionable rows.
 */
export function isInboxRecipientResponsible(item: InboxItem): boolean {
  if (
    item.type === "mentioned"
    || item.type === "review_requested"
    || item.type === "issue_assigned"
  ) {
    return true;
  }
  const hasOwnershipProjection =
    item.issue_creator_id !== undefined || item.issue_assignee_id !== undefined;
  if (!hasOwnershipProjection) return true;

  const isCreator =
    item.issue_creator_id != null
    && item.issue_creator_id === item.recipient_id
    && (!item.issue_creator_type || item.issue_creator_type === item.recipient_type);
  const isAssignee =
    item.issue_assignee_id != null
    && item.issue_assignee_id === item.recipient_id
    && (!item.issue_assignee_type || item.issue_assignee_type === item.recipient_type);

  return isCreator || isAssignee;
}

const ACTIVE_TASK_STATUSES = new Set([
  "queued",
  "dispatched",
  "waiting_local_directory",
  "running",
]);

/** A successful later run proves an older failure no longer blocks the issue. */
export function resolveInboxAttention(
  item: InboxItem,
  category: IssueStatusCategory | null | undefined,
  latestTaskStatus: string | null | undefined,
): InboxAttention | null {
  if (category === "done" || category === "cancelled") return null;
  if (item.type === "quick_create_failed") return { priority: "blocked", reason: "quick_create" };
  if (!item.issue_id) return null;

  if (latestTaskStatus && ACTIVE_TASK_STATUSES.has(latestTaskStatus)) {
    // A human teammate @-mentioning the recipient while an agent is running still needs a reply.
    if (item.type === "mentioned" && item.actor_type === "member") {
      return { priority: "waiting", reason: "follow_up" };
    }
    return null;
  }

  const responsible = isInboxRecipientResponsible(item);

  // Tier 1: Blocked & failed (workflow is stuck and needs intervention).
  if (category === "blocked") {
    return responsible ? { priority: "blocked", reason: "blocked" } : null;
  }
  if (latestTaskStatus === "failed" || (!latestTaskStatus && item.type === "task_failed")) {
    return responsible ? { priority: "blocked", reason: "failed" } : null;
  }

  // Tier 2: Review & follow-up (awaiting human acceptance or response).
  if (item.type === "review_requested") {
    return { priority: "waiting", reason: "review" };
  }
  if (category === "in_review") {
    return responsible ? { priority: "waiting", reason: "review" } : null;
  }
  if (item.type === "mentioned") {
    return { priority: "waiting", reason: "follow_up" };
  }

  return null;
}

/**
 * Splits inbox rows into three action tiers:
 * 1. `blocked` — workflow stuck / execution failed
 * 2. `waiting` — awaiting human review or follow-up
 * 3. `other` — FYI / ordinary updates
 *
 * `actionable` preserves the combined `[...blocked, ...waiting]` order.
 */
export function splitInboxAttention<T extends { attention: InboxAttention | null }>(rows: readonly T[]): {
  blocked: T[];
  waiting: T[];
  actionable: T[];
  other: T[];
} {
  const blocked = rows.filter((row) => row.attention?.priority === "blocked");
  const waiting = rows.filter((row) => row.attention?.priority === "waiting");
  const other = rows.filter((row) => row.attention === null);
  return {
    blocked,
    waiting,
    actionable: [...blocked, ...waiting],
    other,
  };
}
