// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
import { InboxItemListSchema } from "./schemas";

vi.mock("../platform/workspace-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("../platform/workspace-storage")>(),
  getCurrentSlug: () => "other-active-workspace",
}));

afterEach(() => vi.unstubAllGlobals());

const workspaceId = "11111111-1111-4111-8111-111111111111";
const issueId = "22222222-2222-4222-8222-222222222222";
const itemId = "33333333-3333-4333-8333-333333333333";
const pinnedAt = "2026-12-08T09:00:00.123456Z";
const receipt = { workspace_id: workspaceId, group_kind: "issue", group_id: issueId, pinned_at: pinnedAt, pin_revision: 4 };
const row = { id: itemId, workspace_id: workspaceId, recipient_id: "member-1", recipient_type: "member", type: "new_comment", severity: "info", issue_id: issueId, title: "Notification", read: false, archived: false, created_at: "2026-12-01T08:00:00Z" };

function respond(value: unknown, status = 200) {
  const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Inbox pin API boundary", () => {
  it("captures the source workspace and confirms the exact requested group and pin state", async () => {
    const request = respond(receipt);
    await expect(new ApiClient("https://api.example.test").setInboxPin(itemId, {
      pinned: true, expected_revision: 3,
    }, { workspaceId, issueId })).resolves.toEqual(receipt);
    const [url, init] = request.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.example.test/api/inbox/${itemId}/pin`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ pinned: true, expected_revision: 3 });
    expect(new Headers(init?.headers).get("X-Workspace-ID")).toBe(workspaceId);
    expect(new Headers(init?.headers).get("X-Workspace-Slug")).toBe("");
  });

  it("uses the notification identity for an issue-less unpin", async () => {
    const unpinned = { ...receipt, group_kind: "item", group_id: itemId, pinned_at: null };
    respond(unpinned);
    await expect(new ApiClient("https://api.example.test").setInboxPin(itemId, {
      pinned: false, expected_revision: 3,
    }, { workspaceId, issueId: null })).resolves.toEqual(unpinned);
  });

  it.each([
    {}, { ...receipt, pinned_at: null }, { ...receipt, pinned_at: "bad-time" },
    { ...receipt, pin_revision: 0 }, { ...receipt, pin_revision: 3 }, { ...receipt, pin_revision: 3.5 },
    { ...receipt, workspace_id: itemId }, { ...receipt, group_kind: "item" }, { ...receipt, group_id: itemId },
  ])("rejects malformed or unconfirmed successful receipts", async (value) => {
    respond(value);
    await expect(new ApiClient("https://api.example.test").setInboxPin(itemId, {
      pinned: true, expected_revision: 3,
    }, { workspaceId, issueId })).rejects.toThrow("Invalid inbox pin response");
  });

  it("rejects an unpin receipt still carrying a pin", async () => {
    respond(receipt);
    await expect(new ApiClient("https://api.example.test").setInboxPin(itemId, {
      pinned: false, expected_revision: 3,
    }, { workspaceId, issueId })).rejects.toThrow("Invalid inbox pin response");
  });

  it("surfaces an unsupported old backend rather than pretending the pin persisted", async () => {
    respond({ error: "Not found" }, 404);
    await expect(new ApiClient("https://api.example.test").setInboxPin(itemId, {
      pinned: true, expected_revision: 0,
    }, { workspaceId, issueId })).rejects.toMatchObject({ status: 404 });
  });

  it("preserves absent fields from old list responses and accepts valid pin projections", () => {
    expect(InboxItemListSchema.parse([row])).toEqual([row]);
    expect(InboxItemListSchema.parse([{ ...row, pinned_at: pinnedAt, pin_revision: 4 }])[0]).toMatchObject({ pinned_at: pinnedAt, pin_revision: 4 });
  });

  it.each([{ pinned_at: 123 }, { pinned_at: "bad-time" }, { pin_revision: -1 }, { pin_revision: 1.5 }])(
    "does not turn malformed pin state into a successful list projection", (fields) => {
      expect(InboxItemListSchema.safeParse([{ ...row, ...fields }]).success).toBe(false);
    },
  );
});
