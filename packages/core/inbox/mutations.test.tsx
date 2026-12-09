/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { setApiInstance } from "../api";
import { ApiClient, ApiError } from "../api/client";
import type { InboxItem, InboxSnoozeReceipt } from "../types";
import {
  useMarkInboxUnread, useUnarchiveInbox, useInboxBatchArchive,
  useSnoozeInboxItem, useUnsnoozeInboxItem, useUndoInboxSnooze,
} from "./mutations";
import { inboxKeys } from "./queries";

vi.mock("../hooks", () => ({
  useWorkspaceId: () => "workspace-1",
}));

const WORKSPACE_ID = "workspace-1";
const entryKey = ["inbox-entry", "server-session", "viewer", WORKSPACE_ID] as const;

function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "inbox-1",
    workspace_id: WORKSPACE_ID,
    recipient_type: "member",
    recipient_id: "member-1",
    actor_type: "agent",
    actor_id: "agent-1",
    type: "new_comment",
    severity: "info",
    issue_id: "issue-1",
    title: "Issue title",
    body: null,
    issue_status: null,
    read: false,
    archived: true,
    created_at: "2026-06-15T08:00:00Z",
    details: null,
    ...overrides,
  };
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function archivedCache(qc: QueryClient) {
  return qc.getQueryData<InboxItem[]>(inboxKeys.archived(WORKSPACE_ID)) ?? [];
}

function listCache(qc: QueryClient) {
  return qc.getQueryData<InboxItem[]>(inboxKeys.list(WORKSPACE_ID)) ?? [];
}

describe("useMarkInboxUnread", () => {
  let queryClient: QueryClient;
  let markInboxUnread: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    markInboxUnread = vi.fn(async (id: string) => item({ id, read: false }));
    setApiInstance({ markInboxUnread } as unknown as ApiClient);
  });

  it("flips only the targeted item unread, in both lists", async () => {
    // Item-level, mirroring mark-read: the list shows one row per issue
    // carrying that group's newest item, so flipping siblings would resurrect
    // notifications the user already dealt with without changing the row.
    queryClient.setQueryData<InboxItem[]>(inboxKeys.list(WORKSPACE_ID), [
      item({ id: "inbox-1", read: true, archived: false }),
      item({ id: "sibling", issue_id: "issue-1", read: true, archived: false }),
    ]);
    queryClient.setQueryData<InboxItem[]>(inboxKeys.archived(WORKSPACE_ID), [
      item({ id: "inbox-1", read: true }),
    ]);

    const { result } = renderHook(() => useMarkInboxUnread(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("inbox-1");

    await waitFor(() => {
      expect(
        listCache(queryClient).find((i) => i.id === "inbox-1")?.read,
      ).toBe(false);
    });
    expect(listCache(queryClient).find((i) => i.id === "sibling")?.read).toBe(true);
    // Actioned from either list, patched in both — otherwise a view switch
    // shows two different read states for one notification.
    expect(archivedCache(queryClient)[0]?.read).toBe(false);
  });

  it("refreshes the cross-workspace summary so the switcher dot lights again", async () => {
    queryClient.setQueryData<InboxItem[]>(inboxKeys.list(WORKSPACE_ID), [
      item({ id: "inbox-1", read: true, archived: false }),
    ]);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useMarkInboxUnread(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("inbox-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: inboxKeys.unreadSummary(),
    });
  });

  it("rolls both lists back when the request fails", async () => {
    markInboxUnread.mockRejectedValue(new Error("boom"));
    const active = [item({ id: "inbox-1", read: true, archived: false })];
    const archived = [item({ id: "inbox-1", read: true })];
    queryClient.setQueryData<InboxItem[]>(inboxKeys.list(WORKSPACE_ID), active);
    queryClient.setQueryData<InboxItem[]>(inboxKeys.archived(WORKSPACE_ID), archived);

    const { result } = renderHook(() => useMarkInboxUnread(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("inbox-1");

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(listCache(queryClient)).toEqual(active);
    expect(archivedCache(queryClient)).toEqual(archived);
  });

  it("also updates a notification viewed from the snoozed cache without cancelling its deadline", async () => {
    const until = "2027-01-01T09:00:00Z";
    queryClient.setQueryData<InboxItem[]>(inboxKeys.snoozed(WORKSPACE_ID), [
      item({ id: "inbox-1", read: true, archived: false, snoozed_until: until }),
    ]);
    const { result } = renderHook(() => useMarkInboxUnread(), { wrapper: createWrapper(queryClient) });
    result.current.mutate("inbox-1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData<InboxItem[]>(inboxKeys.snoozed(WORKSPACE_ID))?.[0])
      .toMatchObject({ read: false, snoozed_until: until });
  });
});

describe("useUnarchiveInbox", () => {
  let queryClient: QueryClient;
  let unarchiveInbox: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    unarchiveInbox = vi.fn(async (id: string) => item({ id, archived: false }));
    setApiInstance({ unarchiveInbox } as unknown as ApiClient);
  });

  it("drops the whole issue group out of the archived list optimistically", async () => {
    // Archiving is issue-level, so restoring has to bring every sibling back —
    // leaving one behind would keep the issue in the archived list.
    queryClient.setQueryData<InboxItem[]>(inboxKeys.archived(WORKSPACE_ID), [
      item({ id: "sibling-a", issue_id: "issue-1" }),
      item({ id: "sibling-b", issue_id: "issue-1" }),
      item({ id: "other-issue", issue_id: "issue-2" }),
    ]);

    const { result } = renderHook(() => useUnarchiveInbox(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("sibling-a");

    await waitFor(() => {
      const stillArchived = archivedCache(queryClient).filter((i) => i.archived);
      expect(stillArchived.map((i) => i.id)).toEqual(["other-issue"]);
    });
  });

  it("preserves unread state and refreshes the badge sources, so the badge rises again", async () => {
    // Restoring an item that was archived while unread legitimately RAISES the
    // unread badge: the count only ever included non-archived items. Two halves
    // make that work, and this covers the client's half — never touch `read`,
    // and re-pull both the workspace list (the Inbox nav count) and the
    // cross-workspace summary (the switcher dot). The server's half — that
    // UnarchiveInboxItem leaves `read` alone — is pinned by
    // TestUnarchiveInboxPreservesUnread in the Go suite.
    queryClient.setQueryData<InboxItem[]>(inboxKeys.archived(WORKSPACE_ID), [
      item({ id: "inbox-1", read: false }),
    ]);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    const { result } = renderHook(() => useUnarchiveInbox(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("inbox-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // No cache write may flip `read` — an unread item must come back unread.
    expect(archivedCache(queryClient).every((i) => i.read === false)).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: inboxKeys.all(WORKSPACE_ID),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: inboxKeys.unreadSummary(),
    });
  });

  it("rolls the archived list back when the request fails", async () => {
    unarchiveInbox.mockRejectedValue(new Error("boom"));
    const original = [item({ id: "inbox-1" })];
    queryClient.setQueryData<InboxItem[]>(
      inboxKeys.archived(WORKSPACE_ID),
      original,
    );

    const { result } = renderHook(() => useUnarchiveInbox(), {
      wrapper: createWrapper(queryClient),
    });
    result.current.mutate("inbox-1");

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(archivedCache(queryClient)).toEqual(original);
  });
});

describe("personal Inbox snooze mutations", () => {
  const until = "2027-01-01T09:00:00Z";
  const receipt: InboxSnoozeReceipt = {
    workspace_id: WORKSPACE_ID, group_kind: "issue", group_id: "issue-1", revision: 4,
    snoozed_until: until, reminded_at: null, undo_token: "undo-4",
  };

  function setup() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const client = new ApiClient("https://api.example.test");
    const snooze = vi.spyOn(client, "snoozeInboxItem").mockResolvedValue(receipt);
    const unsnooze = vi.spyOn(client, "unsnoozeInboxItem").mockResolvedValue({ ...receipt, snoozed_until: null });
    const undo = vi.spyOn(client, "undoInboxSnooze").mockResolvedValue({ ...receipt, revision: 5, snoozed_until: null });
    setApiInstance(client);
    qc.setQueryData(inboxKeys.list(WORKSPACE_ID), [item({ archived: false })]);
    qc.setQueryData(inboxKeys.snoozed(WORKSPACE_ID), []);
    qc.setQueryData(inboxKeys.archived(WORKSPACE_ID), [item()]);
    qc.setQueryData(inboxKeys.unreadSummary(), [{ workspace_id: WORKSPACE_ID, count: 1 }]);
    qc.setQueryData(entryKey, { workspace: { unread_count: 1 } });
    return { qc, snooze, unsnooze, undo };
  }

  it("keeps the original lists until authoritative success, then invalidates every affected projection", async () => {
    const { qc, snooze } = setup();
    let resolve: (value: InboxSnoozeReceipt) => void = () => {};
    snooze.mockReturnValue(new Promise((done) => { resolve = done; }));
    const original = listCache(qc);
    const { result } = renderHook(() => useSnoozeInboxItem(WORKSPACE_ID), { wrapper: createWrapper(qc) });
    result.current.mutate({ id: "inbox-1", snoozedUntil: until, expectedRevision: 3 });
    await waitFor(() => expect(snooze).toHaveBeenCalled());
    expect(listCache(qc)).toEqual(original);
    expect(qc.getQueryState(inboxKeys.list(WORKSPACE_ID))?.isInvalidated).toBe(false);

    resolve(receipt);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(snooze).toHaveBeenCalledWith("inbox-1", {
      snoozed_until: receipt.snoozed_until, expected_revision: 3,
    }, { workspaceId: WORKSPACE_ID });
    for (const key of [inboxKeys.list(WORKSPACE_ID), inboxKeys.snoozed(WORKSPACE_ID), inboxKeys.archived(WORKSPACE_ID), inboxKeys.unreadSummary(), entryKey]) {
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });

  it("keeps the cached notification and read state when saving fails", async () => {
    const { qc, snooze } = setup();
    snooze.mockRejectedValue(new Error("network unavailable"));
    const original = listCache(qc);
    const { result } = renderHook(() => useSnoozeInboxItem(WORKSPACE_ID), { wrapper: createWrapper(qc) });
    result.current.mutate({ id: "inbox-1", snoozedUntil: "2027-01-01T09:00:00Z", expectedRevision: 3 });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(listCache(qc)).toEqual(original);
    expect(qc.getQueryData(inboxKeys.snoozed(WORKSPACE_ID))).toEqual([]);
  });

  it("refreshes a stale undo conflict without rolling back a newer device's deadline", async () => {
    const { qc, undo } = setup();
    const latest = [item({ archived: false, snoozed_until: "2027-02-01T09:00:00Z", snooze_revision: 9 })];
    qc.setQueryData(inboxKeys.snoozed(WORKSPACE_ID), latest);
    undo.mockRejectedValue(new ApiError("snooze changed", 409, "Conflict"));
    const { result } = renderHook(() => useUndoInboxSnooze(WORKSPACE_ID), { wrapper: createWrapper(qc) });
    result.current.mutate({ id: "inbox-1", undoToken: "old-token" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData(inboxKeys.snoozed(WORKSPACE_ID))).toEqual(latest);
    expect(qc.getQueryState(inboxKeys.snoozed(WORKSPACE_ID))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(inboxKeys.unreadSummary())?.isInvalidated).toBe(true);
    expect(qc.getQueryState(entryKey)?.isInvalidated).toBe(true);
  });

  it("passes the original state version for now-reminder and the server token for undo", async () => {
    const { qc, unsnooze, undo } = setup();
    const now = renderHook(() => useUnsnoozeInboxItem(WORKSPACE_ID), { wrapper: createWrapper(qc) });
    const restore = renderHook(() => useUndoInboxSnooze(WORKSPACE_ID), { wrapper: createWrapper(qc) });
    await now.result.current.mutateAsync({ id: "inbox-1", expectedRevision: 3 });
    await restore.result.current.mutateAsync({ id: "inbox-1", undoToken: "undo-4" });
    expect(unsnooze).toHaveBeenCalledWith("inbox-1", { expected_revision: 3 }, { workspaceId: WORKSPACE_ID });
    expect(undo).toHaveBeenCalledWith("inbox-1", { undo_token: "undo-4" }, { workspaceId: WORKSPACE_ID });
    expect(qc.getQueryState(entryKey)?.isInvalidated).toBe(true);
  });
});

it.each(["archive", "undo"])("refreshes unified counts after batch %s without relying on websocket delivery", async (operation) => {
  const archiveInboxBatch = vi.fn(async () => ({}));
  const undoInboxBatchArchive = vi.fn(async () => ({}));
  setApiInstance({ archiveInboxBatch, undoInboxBatchArchive } as unknown as ApiClient);
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  qc.setQueryData(entryKey, { workspace: { unread_count: 1 } });
  const { result } = renderHook(() => useInboxBatchArchive(WORKSPACE_ID), { wrapper: createWrapper(qc) });
  await result.current.mutateAsync(operation === "archive" ? "archive-all" : { undoToken: "undo-batch", workspaceId: WORKSPACE_ID });
  expect(qc.getQueryState(entryKey)?.isInvalidated).toBe(true);
  qc.clear();
});
