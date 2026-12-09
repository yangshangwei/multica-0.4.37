// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { InboxItem } from "../types";
import { deduplicateInboxItems, inboxGroupKey, isInboxItemPinned, sortPinnedInboxItems } from "./queries";

function item(id: string, overrides: Partial<InboxItem> = {}): InboxItem {
  return { id, workspace_id: "workspace", recipient_type: "member", recipient_id: "viewer", actor_type: null,
    actor_id: null, type: "new_comment", severity: "info", issue_id: id, title: id, body: null, issue_status: null,
    read: false, archived: false, created_at: "2026-12-08T08:00:00Z", details: null, ...overrides };
}

const earlier = "2026-12-08T08:00:00Z", later = "2026-12-08T09:00:00Z";

describe("Inbox pin presentation", () => {
  it("sorts pins by pin time while retaining the original ordinary ordering and input", () => {
    const source = [item("ordinary-new"), item("older-pin", { pinned_at: earlier }), item("ordinary-old"), item("newer-pin", { pinned_at: later })];
    expect(sortPinnedInboxItems(source).map((row) => row.id)).toEqual(["newer-pin", "older-pin", "ordinary-new", "ordinary-old"]);
    expect(source.map((row) => row.id)).toEqual(["ordinary-new", "older-pin", "ordinary-old", "newer-pin"]);
  });

  it("breaks equal pin times by stable group identity independent of input order", () => {
    const a = item("a-notification", { issue_id: "a", pinned_at: earlier });
    const b = item("b-notification", { issue_id: "b", pinned_at: earlier });
    expect(sortPinnedInboxItems([b, a])).toEqual([a, b]);
    expect(sortPinnedInboxItems([a, b])).toEqual([a, b]);
  });

  it.each([undefined, null, "", "invalid"])("treats missing or invalid timestamp %s as unpinned", (pinned_at) => {
    expect(isInboxItemPinned(item("ordinary", { pinned_at }))).toBe(false);
  });

  it("accepts a finite timestamp regardless of its epoch", () => {
    expect(isInboxItemPinned(item("pin", { pinned_at: "1970-01-01T00:00:00Z" }))).toBe(true);
  });

  it("keeps the new notification representative pinned and restores its time position on unpin", () => {
    const source = [item("a-old", { issue_id: "a", pinned_at: earlier, created_at: "2026-12-01T08:00:00Z" }),
      item("a-new", { issue_id: "a", pinned_at: earlier, created_at: "2026-12-07T08:00:00Z" }), item("b", { created_at: later })];
    const grouped = deduplicateInboxItems(source);
    expect(sortPinnedInboxItems(grouped).map((row) => row.id)).toEqual(["a-new", "b"]);
    expect(sortPinnedInboxItems(grouped.map((row) => ({ ...row, pinned_at: null }))).map((row) => row.id)).toEqual(["b", "a-new"]);
  });

  it("retains standalone item and workspace group identity", () => {
    expect(inboxGroupKey(item("a", { issue_id: null }))).not.toBe(inboxGroupKey(item("b", { issue_id: null })));
    expect(inboxGroupKey(item("a"))).not.toBe(inboxGroupKey(item("a", { workspace_id: "other" })));
    expect(inboxGroupKey(item("old", { issue_id: "a" }))).toBe(inboxGroupKey(item("new", { issue_id: "a" })));
  });
});
