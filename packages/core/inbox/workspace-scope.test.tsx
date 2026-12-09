// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { setApiInstance } from "../api";
import type { ApiClient } from "../api/client";
import { useWorkspaceId } from "../hooks";
import { WorkspaceScopeProvider, useWorkspacePaths } from "../paths";
import { getCurrentSlug, getCurrentWsId, setCurrentWorkspace } from "../platform/workspace-storage";
import { useUpdateIssue } from "../issues/mutations";
import { issueKeys } from "../issues/queries";
import type { InboxItem, Issue } from "../types";
import { useMarkInboxRead } from "./mutations";
import { inboxKeys } from "./queries";

const auth = vi.hoisted(() => ({ userId: "viewer" }));
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: auth.userId } }) } }));

const selected = vi.hoisted(() => ({ id: "space-a", slug: "alpha" }));
afterEach(() => { auth.userId = "viewer"; selected.id = "space-a"; selected.slug = "alpha"; setCurrentWorkspace(null, null); });

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}><WorkspaceScopeProvider scope={{ ...selected }}>{children}</WorkspaceScopeProvider></QueryClientProvider>;
  };
}
function setup() {
  setCurrentWorkspace(null, null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  return { client, wrapper: wrapper(client) };
}

describe("ordinary account panel workspace scope", () => {
  it("provides identity and paths without populating the global mirror", () => {
    setApiInstance({ listWorkspaces: async () => [] } as unknown as ApiClient);
    const { wrapper } = setup();
    const { result, rerender } = renderHook(() => ({ id: useWorkspaceId(), path: useWorkspacePaths().issues() }), { wrapper });
    expect(result.current).toEqual({ id: "space-a", path: "/alpha/issues" });
    selected.id = "space-b"; selected.slug = "beta";
    rerender();
    expect(result.current).toEqual({ id: "space-b", path: "/beta/issues" });
    expect(getCurrentWsId()).toBeNull();
    expect(getCurrentSlug()).toBeNull();
  });

  it("rolls a failed read back only in the workspace that sent it", async () => {
    let reject!: (reason: Error) => void;
    const read = vi.fn(() => new Promise<void>((_resolve, rejectRequest) => { reject = rejectRequest; }));
    setApiInstance({ listWorkspaces: async () => [], markInboxRead: read } as unknown as ApiClient);
    const { client, wrapper } = setup();
    const original = [{ id: "notice", workspace_id: "space-a", read: false }] as InboxItem[];
    const other = [{ id: "notice", workspace_id: "space-b", read: true }] as InboxItem[];
    client.setQueryData(inboxKeys.list("space-a"), original);
    client.setQueryData(inboxKeys.list("space-b"), other);
    const { result, rerender } = renderHook(useMarkInboxRead, { wrapper });
    let completion!: Promise<unknown>;
    act(() => { completion = result.current.mutateAsync("notice").catch(() => undefined); });
    await waitFor(() => expect(read).toHaveBeenCalledWith("notice", { workspaceId: "space-a" }));
    selected.id = "space-b"; selected.slug = "beta"; rerender();
    await act(async () => { reject(new Error("refused")); await completion; });
    expect(client.getQueryData(inboxKeys.list("space-a"))).toEqual(original);
    expect(client.getQueryData(inboxKeys.list("space-b"))).toBe(other);
    expect(client.getQueryState(inboxKeys.list("space-b"))?.isInvalidated).toBe(false);
    expect(getCurrentWsId()).toBeNull();
  });

  it("keeps a delayed issue receipt in its original cache after scope changes", async () => {
    let resolve!: (issue: Issue) => void;
    const update = vi.fn(() => new Promise<Issue>((done) => { resolve = done; }));
    setApiInstance({ listWorkspaces: async () => [], updateIssue: update } as unknown as ApiClient);
    const { client, wrapper } = setup();
    const original = { id: "issue", workspace_id: "space-a", title: "A", status: "todo", metadata: {}, properties: {}, labels: [] } as unknown as Issue;
    const other = { ...original, workspace_id: "space-b", title: "B" };
    client.setQueryData(issueKeys.detail("space-a", "issue"), original);
    client.setQueryData(issueKeys.detail("space-b", "issue"), other);
    const { result, rerender } = renderHook(useUpdateIssue, { wrapper });
    let completion!: Promise<unknown>;
    act(() => { completion = result.current.mutateAsync({ id: "issue", title: "A updated" }); });
    await waitFor(() => expect(update).toHaveBeenCalledWith("issue", { title: "A updated" }, { workspaceId: "space-a" }));
    selected.id = "space-b"; selected.slug = "beta"; rerender();
    await act(async () => { resolve({ ...original, title: "A updated" }); await completion; });
    expect(client.getQueryData<Issue>(issueKeys.detail("space-a", "issue"))?.title).toBe("A updated");
    expect(client.getQueryData(issueKeys.detail("space-b", "issue"))).toBe(other);
    expect(client.getQueryState(issueKeys.detail("space-b", "issue"))?.isInvalidated).toBe(false);
  });
  it.each(["client", "credentials", "viewer"] as const)("drops an old issue receipt after a %s switch with the same QueryClient", async (kind) => {
    let resolve!: (issue: Issue) => void;
    let epoch = "original";
    const source = { listWorkspaces: async () => [], getSessionScope: () => epoch, updateIssue: vi.fn(() => new Promise<Issue>((done) => { resolve = done; })) };
    setApiInstance(source as unknown as ApiClient);
    const { client, wrapper } = setup();
    const original = { id: "issue", workspace_id: "space-a", title: "original", metadata: {}, properties: {}, labels: [] } as unknown as Issue;
    client.setQueryData(issueKeys.detail("space-a", "issue"), original);
    const { result } = renderHook(useUpdateIssue, { wrapper });
    let completion!: Promise<unknown>;
    act(() => { completion = result.current.mutateAsync({ id: "issue", title: "old write" }).catch((error: Error) => error); });
    await waitFor(() => expect(source.updateIssue).toHaveBeenCalled());
    if (kind === "client") setApiInstance({ ...source } as unknown as ApiClient);
    else if (kind === "credentials") epoch = "next";
    else auth.userId = "next-viewer";
    client.clear();
    const nextViewer = { ...original, title: "new viewer" };
    client.setQueryData(issueKeys.detail("space-a", "issue"), nextViewer);
    await act(async () => { resolve({ ...original, title: "old write" }); await completion; });
    expect(await completion).toMatchObject({ name: "AbortError" });
    expect(client.getQueryData(issueKeys.detail("space-a", "issue"))).toBe(nextViewer);
    expect(client.getQueryState(issueKeys.detail("space-a", "issue"))?.isInvalidated).toBe(false);
  });

  it("does not roll an old read failure into a replacement viewer's cache", async () => {
    let reject!: (error: Error) => void;
    const read = vi.fn(() => new Promise<void>((_done, fail) => { reject = fail; }));
    const source = { listWorkspaces: async () => [], markInboxRead: read };
    setApiInstance(source as unknown as ApiClient);
    const { client, wrapper } = setup();
    client.setQueryData(inboxKeys.list("space-a"), [{ id: "notice", read: false }]);
    const { result } = renderHook(useMarkInboxRead, { wrapper });
    let completion!: Promise<unknown>;
    act(() => { completion = result.current.mutateAsync("notice").catch(() => undefined); });
    await waitFor(() => expect(read).toHaveBeenCalled());
    auth.userId = "next-viewer";
    client.clear();
    const nextViewer = [{ id: "notice", read: true }];
    client.setQueryData(inboxKeys.list("space-a"), nextViewer);
    await act(async () => { reject(new Error("old failure")); await completion; });
    expect(client.getQueryData(inboxKeys.list("space-a"))).toBe(nextViewer);
    expect(client.getQueryState(inboxKeys.list("space-a"))?.isInvalidated).toBe(false);
  });

  it("does not patch or dispatch if the session changes while optimistic cancellation waits", async () => {
    const read = vi.fn(async () => {});
    setApiInstance({ listWorkspaces: async () => [], markInboxRead: read } as unknown as ApiClient);
    const { client, wrapper } = setup();
    let finishCancellation!: () => void;
    vi.spyOn(client, "cancelQueries").mockImplementationOnce(() => new Promise<void>((done) => { finishCancellation = done; }));
    const { result } = renderHook(useMarkInboxRead, { wrapper });
    let completion!: Promise<unknown>;
    act(() => { completion = result.current.mutateAsync("notice").catch((error: Error) => error); });
    await waitFor(() => expect(finishCancellation).toBeDefined());
    auth.userId = "next-viewer";
    const nextViewer = [{ id: "notice", read: false }];
    client.setQueryData(inboxKeys.list("space-a"), nextViewer);
    await act(async () => { finishCancellation(); await completion; });
    expect(await completion).toMatchObject({ name: "AbortError" });
    expect(read).not.toHaveBeenCalled();
    expect(client.getQueryData(inboxKeys.list("space-a"))).toBe(nextViewer);
  });

});
