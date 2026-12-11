import { describe, expect, it } from "vitest";
import type { InboxItem } from "../types";
import {
  isInboxRecipientResponsible,
  resolveInboxAttention,
  resolveInboxStatusCategory,
  splitInboxAttention,
} from "./attention";

function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "inbox-1",
    workspace_id: "workspace-1",
    recipient_type: "member",
    recipient_id: "member-1",
    actor_type: "agent",
    actor_id: "agent-1",
    type: "new_comment",
    severity: "info",
    issue_id: "issue-1",
    title: "Review release",
    body: null,
    issue_status: "in_review",
    read: true,
    archived: false,
    created_at: "2026-12-10T08:00:00Z",
    details: null,
    ...overrides,
  };
}

describe("isInboxRecipientResponsible", () => {
  it("defaults to true when an older backend omits ownership projections", () => {
    expect(isInboxRecipientResponsible(item())).toBe(true);
  });

  it("identifies creator, assignee, and direct requests as responsible while filtering observers", () => {
    const observer = item({
      type: "status_changed",
      issue_creator_type: "member",
      issue_creator_id: "member-2",
      issue_assignee_type: "agent",
      issue_assignee_id: "agent-1",
    });
    expect(isInboxRecipientResponsible(observer)).toBe(false);

    expect(isInboxRecipientResponsible({ ...observer, issue_creator_id: "member-1" })).toBe(true);
    expect(isInboxRecipientResponsible({
      ...observer,
      issue_assignee_type: "member",
      issue_assignee_id: "member-1",
    })).toBe(true);
    expect(isInboxRecipientResponsible({ ...observer, type: "mentioned" })).toBe(true);
    expect(isInboxRecipientResponsible({ ...observer, type: "review_requested" })).toBe(true);
    expect(isInboxRecipientResponsible({ ...observer, type: "issue_assigned" })).toBe(true);
  });
});

describe("resolveInboxAttention", () => {
  it("does not depend on a loaded custom status catalog for known action states", () => {
    expect(resolveInboxStatusCategory("human_review", undefined)).toBe("in_review");
    expect(resolveInboxStatusCategory("blocked", undefined)).toBe("blocked");
    expect(resolveInboxStatusCategory("shipped", "done")).toBe("done");
    expect(resolveInboxStatusCategory("todo", "todo")).toBe("todo");
    expect(resolveInboxStatusCategory("new_custom_status", undefined)).toBeNull();
  });

  it("keeps a blocked task actionable after reading, while its workflow is still waiting", () => {
    expect(resolveInboxAttention(item(), "blocked", null)).toEqual({
      priority: "blocked",
      reason: "blocked",
    });
  });

  it.each(["queued", "dispatched", "waiting_local_directory", "running"])(
    "does not ask for immediate human action while a blocked issue has a %s run",
    (status) => {
      expect(resolveInboxAttention(item(), "blocked", status)).toBeNull();
    },
  );

  it("uses the server-projected latest run so a later success clears an older failure", () => {
    expect(resolveInboxAttention(item(), "todo", "completed")).toBeNull();
    expect(resolveInboxAttention(item({ type: "task_failed" }), "todo", "completed")).toBeNull();
  });

  it("shows a current failure and hides queued or running work", () => {
    expect(resolveInboxAttention(item(), "in_progress", "failed")).toEqual({
      priority: "blocked",
      reason: "failed",
    });
    expect(resolveInboxAttention(item(), "in_progress", "running")).toBeNull();
    expect(resolveInboxAttention(item(), "todo", "queued")).toBeNull();
  });

  it("does not keep completed or cancelled work in the action queue", () => {
    expect(resolveInboxAttention(item({ type: "task_failed" }), "done", "failed")).toBeNull();
    expect(resolveInboxAttention(item({ type: "task_failed" }), "cancelled", null)).toBeNull();
    expect(resolveInboxAttention(item({ type: "mentioned" }), "done", "completed")).toBeNull();
  });

  it("uses an explicit failure notification when an older backend omits the latest run", () => {
    expect(resolveInboxAttention(item({ type: "task_failed" }), "in_progress", undefined)).toEqual({
      priority: "blocked",
      reason: "failed",
    });
  });

  it("treats in_review issues as waiting for review regardless of notification type when responsible", () => {
    expect(resolveInboxAttention(item({ type: "status_changed" }), "in_review", "completed")).toEqual({
      priority: "waiting",
      reason: "review",
    });
    expect(resolveInboxAttention(item({ type: "new_comment" }), "in_review", null)).toEqual({
      priority: "waiting",
      reason: "review",
    });
    expect(resolveInboxAttention(item({ type: "review_requested" }), "in_review", "completed")).toEqual({
      priority: "waiting",
      reason: "review",
    });
  });

  it("keeps observer-only in_review and blocked notifications out of the action tiers", () => {
    const observer = item({
      type: "status_changed",
      issue_creator_type: "member",
      issue_creator_id: "member-2",
      issue_assignee_type: "agent",
      issue_assignee_id: "agent-1",
    });
    expect(resolveInboxAttention(observer, "in_review", "completed")).toBeNull();
    expect(resolveInboxAttention(observer, "blocked", null)).toBeNull();
    expect(resolveInboxAttention(observer, "in_progress", "failed")).toBeNull();
  });

  it("places in-progress @mentions into the waiting follow-up tier", () => {
    expect(resolveInboxAttention(item({ type: "mentioned" }), "in_progress", "completed")).toEqual({
      priority: "waiting",
      reason: "follow_up",
    });
    expect(resolveInboxAttention(item({ type: "mentioned" }), "in_progress", null)).toEqual({
      priority: "waiting",
      reason: "follow_up",
    });
    expect(resolveInboxAttention(
      item({ type: "mentioned", actor_type: "member", actor_id: "member-2" }),
      "in_progress",
      "running",
    )).toEqual({
      priority: "waiting",
      reason: "follow_up",
    });
  });

  it("keeps quick-create failures actionable without an issue", () => {
    expect(resolveInboxAttention(item({ type: "quick_create_failed", issue_id: null }), null, null)).toEqual({
      priority: "blocked",
      reason: "quick_create",
    });
    expect(resolveInboxAttention(item({ type: "quick_create_failed" }), "done", null)).toBeNull();
  });
});

describe("splitInboxAttention", () => {
  it("splits rows into blocked, waiting, and other tiers with blocked ahead of waiting", () => {
    const rows = [
      { id: "a", attention: null },
      { id: "b", attention: { priority: "waiting" as const, reason: "review" as const } },
      { id: "c", attention: null },
      { id: "d", attention: { priority: "blocked" as const, reason: "failed" as const } },
    ];
    const split = splitInboxAttention(rows);
    expect(split.blocked.map((row) => row.id)).toEqual(["d"]);
    expect(split.waiting.map((row) => row.id)).toEqual(["b"]);
    expect(split.actionable.map((row) => row.id)).toEqual(["d", "b"]);
    expect(split.other.map((row) => row.id)).toEqual(["a", "c"]);
  });
});
