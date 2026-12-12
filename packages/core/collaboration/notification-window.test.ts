// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "../api";
import { collaborationScope } from "./access";
import { collaborationNotificationAnchorOptions, collaborationNotificationsOptions } from "./content-queries";
import type { CollaborationNotification } from "./content-schema";
import { flattenNotificationPages, notificationWindowCoordinate, parseCollaborationNotificationWindow, type CollaborationNotificationWindow } from "./notification-window";
import { withHumanDeliveryContract } from "./test-server";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const time = "2026-12-09T08:00:00.123456Z";
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const clients: QueryClient[] = [];
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); vi.unstubAllGlobals(); });
function notification(n: number): CollaborationNotification {
  return { id: id(n), issue_id: id(90), event_seq: String(n), kind: "comment_created", is_mention: false, source_kind: "comment", source_id: id(n + 100),
    issue_title: "Issue", can_open: true, created_at: time, read_at: null, archived_at: null };
}
function token(direction: "position" | "older" | "newer", n = 5, center = 5, view = "unread", viewer = id(1)) {
  const payload = { version: 1, viewer_id: viewer, view, direction, created_at: time, id: id(n), center_at: time, center_id: id(center) };
  return `ni1.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${"a".repeat(43)}`;
}
const position = token("position");
function page(ids: number[], options: Partial<CollaborationNotificationWindow> = {}): CollaborationNotificationWindow {
  return { window_version: 1, view: "unread", anchor_id: null, position_cursor: position,
    newer_cursor: null, next_cursor: null, unread_count: 8, items: ids.map(notification), ...options };
}

describe("notification window boundary", () => {
  it("requires the initial anchor then permits its absence from stable read and archive refreshes", () => {
    expect(parseCollaborationNotificationWindow(page([6, 5, 4], { anchor_id: id(5) }), "unread", { anchor: id(5) })).not.toBeNull();
    expect(parseCollaborationNotificationWindow(page([6, 4], { anchor_id: id(5) }), "unread", { anchor: id(5) })).toBeNull();
    expect(parseCollaborationNotificationWindow(page([6, 4]), "unread", { position })).not.toBeNull();
    expect(parseCollaborationNotificationWindow(page([]), "unread", { position })).not.toBeNull();
  });

  it.each([
    { window_version: 2 }, { view: "all" }, { position_cursor: "ni2.invalid" }, { unread_count: -1 },
    { position_cursor: token("older") }, { position_cursor: token("position", 6, 5) },
    { anchor_id: id(5) }, { items: [notification(4), notification(5)] }, { items: [notification(5), notification(5)] },
    { items: [{ ...notification(5), read_at: time }] }, { items: [{ ...notification(5), archived_at: time }] },
    { newer_cursor: token("older", 6) }, { next_cursor: token("older", 4, 9) }, { next_cursor: token("older", 3) },
    { items: [{ ...notification(5), can_open: false, issue_title: null, source_kind: "issue", source_id: null }] },
  ])("rejects mismatching window capability %j", (change) => {
    expect(parseCollaborationNotificationWindow({ ...page([6, 5, 4]), ...change }, "unread", { position })).toBeNull();
  });

  it("checks newer and older direction boundaries at microsecond precision", () => {
    expect(parseCollaborationNotificationWindow(page([8, 7]), "unread", { newerCursor: token("newer", 6) })).not.toBeNull();
    expect(parseCollaborationNotificationWindow(page([6, 5]), "unread", { newerCursor: token("newer", 6) })).toBeNull();
    expect(parseCollaborationNotificationWindow(page([3, 2]), "unread", { cursor: token("older", 4) })).not.toBeNull();
    const earlier = { ...notification(99), created_at: "2026-12-09T08:00:00.123455Z" };
    expect(parseCollaborationNotificationWindow(page([], { items: [earlier] }), "unread", { cursor: token("older", 4) })).not.toBeNull();
    expect(parseCollaborationNotificationWindow(page([], { items: [earlier] }), "unread", { newerCursor: token("newer", 4) })).toBeNull();
  });

  it("does not accept arbitrary token JSON or expose duplicate notifications", () => {
    expect(notificationWindowCoordinate(`ni1.e30.${"a".repeat(43)}`)).toBeNull();
    expect(flattenNotificationPages([page([8, 7, 6]), page([6, 5, 4])]).map((item) => item.id)).toEqual([8, 7, 6, 5, 4].map(id));
  });

  it("validates pinned representatives and flattens them after the page items", () => {
    const pinned = { ...notification(20), issue_id: id(20), pinned_at: time, pin_revision: 2 };
    const secondPin = { ...notification(21), issue_id: id(21), pinned_at: time, pin_revision: 1 };
    expect(parseCollaborationNotificationWindow(page([6, 5, 4], { pinned_items: [pinned, secondPin] }), "unread", { position })).not.toBeNull();
    expect(parseCollaborationNotificationWindow(page([6, 5, 4], { pinned_items: [pinned, { ...pinned, id: id(22) }] }), "unread", { position })).toBeNull();
    expect(parseCollaborationNotificationWindow(page([6, 5, 4], { pinned_items: [{ ...pinned, pinned_at: null }] }), "unread", { position })).toBeNull();

    expect(flattenNotificationPages([{ items: [notification(6), notification(5)], pinned_items: [pinned, notification(5)] }]).map((item) => item.id))
      .toEqual([id(6), id(5), id(20)]);
  });

  it("requires snoozed window members to carry snooze state", () => {
    const snoozedPosition = token("position", 5, 5, "snoozed");
    const snoozedPage = { ...page([5]), view: "snoozed", position_cursor: snoozedPosition,
      items: [{ ...notification(5), snoozed_until: "2027-01-01T09:00:00Z" }] };
    expect(parseCollaborationNotificationWindow(snoozedPage, "snoozed", { position: snoozedPosition })).not.toBeNull();
    expect(parseCollaborationNotificationWindow({ ...snoozedPage, items: [notification(5)] }, "snoozed", { position: snoozedPosition })).toBeNull();
  });
});

describe("notification window queries", () => {
  function setup() {
    setApiInstance(new ApiClient("https://server.example"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
    return { client, scope: collaborationScope(id(1)) };
  }
  it("uses separate anchor and position caches and rebuilds a prepended chain from the stable center", async () => {
    const { client, scope } = setup();
    const requests: URLSearchParams[] = [];
    let processed = false;
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn(async (url: string) => {
      const query = new URL(url).searchParams; requests.push(query);
      const result = query.has("newer_cursor") ? page([8, 7], { next_cursor: token("older", 7) })
        : query.get("cursor") === token("older", 7) ? page(processed ? [6, 4] : [6, 5, 4], { next_cursor: token("older", 4), newer_cursor: token("newer", 6) })
        : query.has("cursor") ? page([3, 2])
        : page(processed ? [6, 4] : [6, 5, 4], { anchor_id: query.has("anchor") ? id(5) : null,
          newer_cursor: token("newer", 6), next_cursor: token("older", 4) });
      return new Response(JSON.stringify(result));
    })));
    const anchor = await client.fetchQuery(collaborationNotificationAnchorOptions(client, scope, "unread", id(5)));
    expect(anchor.anchor_id).toBe(id(5));
    const options = collaborationNotificationsOptions(client, scope, "unread", anchor.position_cursor);
    const observer = new InfiniteQueryObserver(client, options);
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch();
      await observer.fetchPreviousPage();
      await observer.fetchNextPage();
      expect(flattenNotificationPages(observer.getCurrentResult().data!.pages).map((item) => item.id)).toEqual([8, 7, 6, 5, 4, 3, 2].map(id));
      const before = requests.length; processed = true;
      await observer.refetch();
      const refreshed = requests.slice(before);
      expect(refreshed[0]!.get("position")).toBe(position);
      expect(refreshed.every((query) => !query.has("anchor"))).toBe(true);
      expect(refreshed[1]!.get("newer_cursor")).toBe(token("newer", 6));
      expect(flattenNotificationPages(observer.getCurrentResult().data!.pages).map((item) => item.id)).toEqual([8, 7, 6, 4, 3, 2].map(id));
      expect(observer.getCurrentResult().isError).toBe(false);
      expect(observer.getCurrentResult().hasPreviousPage).toBe(false);
    } finally { unsubscribe(); }
  });

  it("rejects a page that switches centers even if its own cursor structure is valid", async () => {
    const { client, scope } = setup();
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(new Response(JSON.stringify(page([6], { position_cursor: token("position", 6, 6) }))))));
    const options = collaborationNotificationsOptions(client, scope, "unread", position);
    await expect(client.fetchInfiniteQuery(options)).rejects.toMatchObject({ name: "CollaborationUnavailableError" });
    expect(client.getQueryData(options.queryKey)).toBeUndefined();
  });

  it.each(["anchor", "position"] as const)("rejects a %s window belonging to another viewer", async (mode) => {
    const { client, scope } = setup();
    const otherPosition = token("position", 5, 5, "unread", id(2));
    const value = page([5], { position_cursor: otherPosition, anchor_id: mode === "anchor" ? id(5) : null });
    vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(new Response(JSON.stringify(value)))));
    if (mode === "anchor") {
      await expect(client.fetchQuery(collaborationNotificationAnchorOptions(client, scope, "unread", id(5)))).rejects.toMatchObject({ name: "CollaborationUnavailableError" });
    } else {
      await expect(client.fetchInfiniteQuery(collaborationNotificationsOptions(client, scope, "unread", otherPosition))).rejects.toMatchObject({ name: "CollaborationUnavailableError" });
    }
  });
});
