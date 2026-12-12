// @vitest-environment node
import { withHumanDeliveryContract } from "../collaboration/test-server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
import { setSchemaLogger } from "./schema";
import { noopLogger } from "../logger";
import { setCurrentWorkspace } from "../platform/workspace-storage";

const id = (tail: number) => `00000000-0000-4000-8000-${String(tail).padStart(12, "0")}`;
const timestamp = "2026-11-22T00:00:00Z";
const notification = {
  id: id(1), issue_id: id(2), event_seq: "9007199254740993", kind: "comment_created", is_mention: true,
  source_kind: "comment", source_id: id(3), issue_title: "Shared issue", can_open: true,
  created_at: timestamp, read_at: null, archived_at: null,
};
const page = { items: [notification], unread_count: 7, next_cursor: null };
const workspaceId = id(8);
const issueId = notification.issue_id;
const pinReceipt = { workspace_id: workspaceId, group_kind: "issue", group_id: issueId, pinned_at: timestamp, pin_revision: 2 };
const snoozeReceipt = (revision: number, snoozedUntil: string | null, remindedAt: string | null = null) => ({
  workspace_id: workspaceId, group_kind: "issue", group_id: issueId, revision,
  snoozed_until: snoozedUntil, reminded_at: remindedAt, undo_token: id(7),
});
const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); setCurrentWorkspace(null, null); setSchemaLogger(noopLogger); });

describe("collaboration notification transport", () => {
  it.each(["unread", "all", "snoozed", "archived"] as const)("requests %s with the original cursor and no workspace headers", async (view) => {
    setCurrentWorkspace("ambient", id(9));
    const wire = { ...page, view, items: [{ ...notification, archived_at: view === "archived" ? timestamp : null,
      ...(view === "snoozed" ? { snoozed_until: timestamp } : {}) }] };
    const fetch = vi.fn().mockResolvedValue(response(wire));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    const cancellation = new AbortController();
    const signal = cancellation.signal;
    expect(await new ApiClient("https://server.example").getCollaborationNotifications({ view, cursor: "next+page/=" }, { signal })).toEqual(wire);
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(url).searchParams).toEqual(new URLSearchParams({ limit: "50", cursor: "next+page/=", view }));
    expect(new URL(url).pathname).toBe("/api/me/collaboration-notifications");
    const headers = new Headers(init.headers);
    expect(headers.has("X-Workspace-ID")).toBe(false);
    expect(headers.has("X-Workspace-Slug")).toBe(false);
    expect(init.signal.aborted).toBe(false);
    cancellation.abort();
    expect(init.signal.aborted).toBe(true);
    expect(init.method ?? "GET").toBe("GET");
  });

  it.each([undefined, "all"] as const)("accepts an unarchived legacy envelope for the %s view", async (view) => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response(page))));
    expect(await new ApiClient("https://server.example").getCollaborationNotifications({ view })).toEqual(page);
  });

  it.each(["unread", "archived"] as const)("requires the %s response identity even on an empty page", async (view) => {
    const api = new ApiClient("https://server.example");
    const empty = { items: [], unread_count: 7, next_cursor: null };
    for (const marker of [undefined, "all", view === "unread" ? "archived" : "unread"]) {
      vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ ...empty, view: marker }))));
      expect(await api.getCollaborationNotifications({ view })).toBeNull();
    }
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ ...empty, view }))));
    expect(await api.getCollaborationNotifications({ view })).toEqual({ ...empty, view });
  });

  it("refuses a mismatching explicit All marker", async () => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ items: [], unread_count: 7, next_cursor: null, view: "archived" }))));
    expect(await new ApiClient("https://server.example").getCollaborationNotifications({ view: "all" })).toBeNull();
  });

  it("preserves the legacy mixed include-archived request", async () => {
    const mixed = { ...page, items: [notification, { ...notification, id: id(4), archived_at: timestamp }] };
    const fetch = vi.fn().mockResolvedValue(response(mixed));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    expect(await new ApiClient("https://server.example").getCollaborationNotifications({ includeArchived: true })).toEqual(mixed);
    const query = new URL(fetch.mock.calls[0]?.[0]).searchParams;
    expect(query.get("include_archived")).toBe("true");
    expect(query.has("view")).toBe(false);
  });

  it.each([true, false])("refuses an explicit view combined with includeArchived=%s before transport", async (includeArchived) => {
    const fetch = vi.fn().mockResolvedValue(response(page));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    await expect(new ApiClient("https://server.example").getCollaborationNotifications({ view: "unread", includeArchived })).rejects.toBeInstanceOf(TypeError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not let the default legacy view return archived membership", async () => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ ...page, items: [{ ...notification, archived_at: timestamp }] }))));
    expect(await new ApiClient("https://server.example").getCollaborationNotifications()).toBeNull();
  });

  it("validates and redacts malformed notification payloads", async () => {
    const warn = vi.fn();
    setSchemaLogger({ ...noopLogger, warn });
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ ...page, view: "unread", items: [{ ...notification, event_seq: "PRIVATE_SENTINEL" }] }))));
    expect(await new ApiClient("https://server.example").getCollaborationNotifications({ view: "unread" })).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("PRIVATE_SENTINEL");
  });

  it("parses pin and snooze state only for readable collaboration notifications", async () => {
    const active = { ...notification, workspace_id: workspaceId, pinned_at: timestamp, pin_revision: 2,
      snoozed_until: null, snooze_revision: 3, snooze_note: "Later" };
    const denied = { ...notification, id: id(4), issue_id: null, can_open: false, issue_title: null,
      source_kind: "issue", source_id: null, workspace_id: workspaceId, pinned_at: timestamp, pin_revision: 2,
      snoozed_until: null, snooze_revision: 3, snooze_note: "Private" };
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ items: [active, denied], unread_count: 7, next_cursor: null }))));
    const result = await new ApiClient("https://server.example").getCollaborationNotifications({ includeArchived: true });
    expect(result?.items[0]).toMatchObject({ workspace_id: workspaceId, pinned_at: timestamp, pin_revision: 2, snooze_revision: 3, snooze_note: "Later" });
    expect(result?.items[1]).not.toHaveProperty("pinned_at");
    expect(result?.items[1]).not.toHaveProperty("snooze_note");
  });

  it.each([
    { pinned_at: "bad-time" }, { pin_revision: -1 }, { snoozed_until: "bad-time" }, { snooze_revision: 1.5 }, { snooze_note: 3 },
  ])("drops a malformed preference field %j without hiding the list", async (change) => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response({ ...page, view: "all", items: [{ ...notification, ...change }] }))));
    const result = await new ApiClient("https://server.example").getCollaborationNotifications({ view: "all" });
    expect(result?.items).toHaveLength(1);
    expect(result?.items[0]).not.toHaveProperty(Object.keys(change)[0]!);
  });

  it("uses the shared inbox pin receipt on the account issue route", async () => {
    setCurrentWorkspace("ambient", id(9));
    const fetch = vi.fn().mockResolvedValue(response(pinReceipt));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    expect(await new ApiClient("https://server.example").setCollaborationIssueInboxPin(issueId, { pinned: true, expected_revision: 1 })).toEqual(pinReceipt);
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(url).pathname).toBe(`/api/me/collaboration-notifications/issues/${issueId}/pin`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ pinned: true, expected_revision: 1 });
    expect(new Headers(init.headers).has("X-Workspace-ID")).toBe(false);
  });

  it.each([
    { action: "snooze" as const, data: { snoozed_until: "2027-01-01T09:30:00.000Z", expected_revision: 1, note: "  after review  " }, receipt: snoozeReceipt(2, "2027-01-01T09:30:00Z"), method: "POST", path: "snooze" },
    { action: "unsnooze" as const, data: { expected_revision: 2 }, receipt: snoozeReceipt(3, null, timestamp), method: "POST", path: "unsnooze" },
    { action: "undo" as const, data: { undo_token: id(7) }, receipt: snoozeReceipt(4, null), method: "POST", path: "snooze/undo" },
  ])("writes the collaboration issue $action through the shared snooze contract", async ({ action, data, receipt, method, path }) => {
    const fetch = vi.fn().mockResolvedValue(response(receipt));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    const client = new ApiClient("https://server.example");
    const result = action === "snooze" ? await client.snoozeCollaborationIssue(issueId, data)
      : action === "unsnooze" ? await client.unsnoozeCollaborationIssue(issueId, data)
        : await client.undoCollaborationIssueSnooze(issueId, data);
    expect(result).toEqual(receipt);
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(url).pathname).toBe(`/api/me/collaboration-notifications/issues/${issueId}/${path}`);
    expect(init.method).toBe(method);
    expect(JSON.parse(String(init.body))).toEqual(action === "snooze"
      ? { snoozed_until: data.snoozed_until, expected_revision: data.expected_revision, note: "after review" }
      : data);
  });

  it.each([
    { workspace_id: workspaceId, group_kind: "item", group_id: issueId, pinned_at: timestamp, pin_revision: 2 },
    { ...pinReceipt, group_id: id(3) }, { ...pinReceipt, pinned_at: null }, { ...pinReceipt, pin_revision: 1 },
  ])("rejects an invalid collaboration pin receipt %j", async (receipt) => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response(receipt))));
    await expect(new ApiClient("https://server.example").setCollaborationIssueInboxPin(issueId, { pinned: true, expected_revision: 1 })).rejects.toThrow("Invalid collaboration issue pin response");
  });

  it.each([
    snoozeReceipt(1, "2027-01-01T09:30:00Z"),
    { ...snoozeReceipt(2, "2027-01-01T09:30:00Z"), group_kind: "item" },
    { ...snoozeReceipt(2, "2027-01-01T09:30:00Z"), group_id: id(3) },
    { ...snoozeReceipt(2, null), snoozed_until: "bad-time" },
  ])("rejects an invalid collaboration snooze receipt %j", async (receipt) => {
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(response(receipt))));
    await expect(new ApiClient("https://server.example").snoozeCollaborationIssue(issueId, {
      snoozed_until: "2027-01-01T09:30:00Z", expected_revision: 1,
    })).rejects.toThrow("Invalid collaboration issue snooze response");
  });

  it.each(["read", "archive", "unarchive"] as const)("retains the confirmed %s receipt without private issue data", async (action) => {
    const receipt = { id: notification.id, read_at: action === "read" ? timestamp : null, archived_at: action === "archive" ? timestamp : null };
    const fetch = vi.fn().mockResolvedValue(response(receipt));
    vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
    expect(await new ApiClient("https://server.example").updateCollaborationNotification(notification.id, action)).toEqual(receipt);
    expect(fetch.mock.calls[0]?.[0]).toBe(`https://server.example/api/me/collaboration-notifications/${notification.id}/${action}`);
    expect(fetch.mock.calls[0]?.[1]?.method).toBe("POST");
  });
});
