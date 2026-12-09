// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { setApiInstance } from "../api";
import { ApiClient, ApiError } from "../api/client";
import type { InboxItem, InboxPinReceipt } from "../types";
import { inboxKeys } from "./queries";
import { useSetInboxPin } from "./mutations";

const wsId = "source-workspace";
const pinnedAt = "2026-12-08T09:00:00Z";
const input = { id: "notification", issueId: "issue", pinned: true, expectedRevision: 0 };
const receipt: InboxPinReceipt = { workspace_id: wsId, group_kind: "issue", group_id: "issue", pinned_at: pinnedAt, pin_revision: 1 };
const keys = [inboxKeys.list(wsId), inboxKeys.archived(wsId), inboxKeys.snoozed(wsId)] as const;
function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return { id: "notification", workspace_id: wsId, recipient_type: "member", recipient_id: "viewer", actor_type: null,
    actor_id: null, type: "new_comment", severity: "info", issue_id: "issue", title: "Notification", body: null, issue_status: null,
    read: false, archived: false, created_at: "2026-12-08T08:00:00Z", details: null, ...overrides };
}
function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const api = new ApiClient("https://api.example.test");
  const setPin = vi.spyOn(api, "setInboxPin").mockResolvedValue(receipt);
  setApiInstance(api);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, setPin, wrapper };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe("useSetInboxPin", () => {
  it("waits for confirmation, then patches only group pin fields across all existing views", async () => {
    const { qc, setPin, wrapper } = setup();
    const pending = deferred<InboxPinReceipt>();
    setPin.mockReturnValue(pending.promise);
    for (const key of keys) qc.setQueryData(key, [item(), item({ id: "new-representative" }), item({ id: "other", issue_id: "other" })]);
    const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
    result.current.mutate(input);
    await waitFor(() => expect(setPin).toHaveBeenCalled());
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]?.pinned_at).toBeUndefined();
    qc.setQueryData<InboxItem[]>(keys[0], (old) => old?.map((row) => ({ ...row, read: true, archived: true, snooze_revision: 7 })));
    pending.resolve(receipt);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(setPin).toHaveBeenCalledWith(input.id, { pinned: true, expected_revision: 0 }, { workspaceId: wsId, issueId: input.issueId });
    for (const key of keys) {
      const rows = qc.getQueryData<InboxItem[]>(key)!;
      expect(rows.slice(0, 2).map((row) => [row.pinned_at, row.pin_revision])).toEqual([[pinnedAt, 1], [pinnedAt, 1]]);
      expect(rows[2]?.pinned_at).toBeUndefined();
      expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
    }
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]).toMatchObject({ read: true, archived: true, snooze_revision: 7 });
    expect(qc.getQueryState(inboxKeys.unreadSummary())).toBeUndefined();
  });

  it.each([new Error("network unavailable"), new ApiError("changed", 409, "Conflict")])(
    "retains concurrent state on failure and refreshes authoritative projections", async (error) => {
      const { qc, setPin, wrapper } = setup();
      const pending = deferred<InboxPinReceipt>();
      setPin.mockReturnValue(pending.promise);
      qc.setQueryData(keys[0], [item()]);
      const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
      result.current.mutate(input);
      await waitFor(() => expect(setPin).toHaveBeenCalled());
      const concurrent = [item({ read: true, pinned_at: pinnedAt, pin_revision: 9, snoozed_until: "2027-01-01T08:00:00Z" })];
      qc.setQueryData(keys[0], concurrent);
      pending.reject(error);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(qc.getQueryData(keys[0])).toEqual(concurrent);
      expect(qc.getQueryState(keys[0])?.isInvalidated).toBe(true);
    },
  );

  it("never applies a receipt behind a newer group revision observed in another cache", async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(keys[0], [item({ pin_revision: 0 })]);
    qc.setQueryData(keys[1], [item({ pin_revision: 2, pinned_at: null })]);
    const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
    await result.current.mutateAsync(input);
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]?.pinned_at).toBeUndefined();
    expect(qc.getQueryData<InboxItem[]>(keys[1])?.[0]).toMatchObject({ pin_revision: 2, pinned_at: null });
  });

  it("cancels an older in-flight list read without reverting a concurrent read-state update", async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(keys[0], [item()]);
    const listResponse = deferred<InboxItem[]>();
    const fetchList = qc.fetchQuery({ queryKey: keys[0], queryFn: () => listResponse.promise }).catch(() => undefined);
    qc.setQueryData(keys[0], [item({ read: true })]);
    const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
    await result.current.mutateAsync(input);
    await fetchList;
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]).toMatchObject({ read: true, pinned_at: pinnedAt, pin_revision: 1 });
    listResponse.resolve([item()]);
    await Promise.resolve();
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]?.pinned_at).toBe(pinnedAt);
  });

  it("does not create unvisited list caches or touch another workspace", async () => {
    const { qc, wrapper } = setup();
    const otherKey = inboxKeys.list("other-workspace");
    const other = [item({ workspace_id: "other-workspace" })];
    qc.setQueryData(keys[0], [item()]);
    qc.setQueryData(otherKey, other);
    const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
    await result.current.mutateAsync(input);
    expect(qc.getQueryState(keys[1])).toBeUndefined();
    expect(qc.getQueryState(keys[2])).toBeUndefined();
    expect(qc.getQueryData(otherKey)).toEqual(other);
    expect(qc.getQueryState(otherKey)?.isInvalidated).toBe(false);
  });

  it("keeps completion scoped to the original workspace after navigation", async () => {
    const { qc, setPin, wrapper } = setup();
    const pending = deferred<InboxPinReceipt>();
    setPin.mockReturnValue(pending.promise);
    qc.setQueryData(keys[0], [item()]);
    qc.setQueryData(inboxKeys.list("other-workspace"), [item({ workspace_id: "other-workspace" })]);
    const { result, rerender } = renderHook(({ workspace }) => useSetInboxPin(workspace), { wrapper, initialProps: { workspace: wsId } });
    result.current.mutate(input);
    await waitFor(() => expect(setPin).toHaveBeenCalled());
    rerender({ workspace: "other-workspace" });
    pending.resolve(receipt);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.[0]?.pinned_at).toBe(pinnedAt);
    expect(qc.getQueryState(inboxKeys.list("other-workspace"))?.isInvalidated).toBe(false);
  });

  it("unpins only the exact standalone notification", async () => {
    const { qc, setPin, wrapper } = setup();
    setPin.mockResolvedValue({ ...receipt, group_kind: "item", group_id: input.id, pinned_at: null, pin_revision: 2 });
    qc.setQueryData(keys[0], [item({ issue_id: null, pinned_at: pinnedAt, pin_revision: 1 }), item({ id: "other", issue_id: null, pinned_at: pinnedAt, pin_revision: 1 })]);
    const { result } = renderHook(() => useSetInboxPin(wsId), { wrapper });
    await result.current.mutateAsync({ ...input, issueId: null, pinned: false, expectedRevision: 1 });
    expect(qc.getQueryData<InboxItem[]>(keys[0])?.map((row) => row.pinned_at)).toEqual([null, pinnedAt]);
  });
});
