// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { selectionSourceAccessOptions } from "./queries";
import type { SelectionOperation } from "./types";

const mocks = vi.hoisted(() => ({
  getIssue: vi.fn(), listComments: vi.fn(), getChatSession: vi.fn(), listChatMessages: vi.fn(),
  getSessionScope: vi.fn(() => "session"), current: vi.fn(() => true),
}));
vi.mock("../api", async (importOriginal) => {
  const original = await importOriginal<typeof import("../api")>();
  return { api: mocks, ApiError: original.ApiError };
});
vi.mock("./runtime", () => ({ isSelectionScopeCurrent: mocks.current }));

const operation: SelectionOperation = {
  id: "operation", action: "create_issue", draftKey: "selection:operation", revision: 0,
  scope: { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 },
  excerpt: { version: 1, text: "private snapshot", label: "Source", capturedAt: "2026-12-09", visibility: "workspace",
    source: { kind: "issue_description", issueId: "issue" } },
  status: "draft", execution: "none", handoff: "pending",
};
const check = (op = operation) => new QueryClient().fetchQuery(selectionSourceAccessOptions(op));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.current.mockReturnValue(true);
  mocks.getSessionScope.mockReturnValue("session");
  mocks.getIssue.mockResolvedValue({ id: "issue", workspace_id: "workspace" });
  mocks.listComments.mockResolvedValue([{ id: "comment", issue_id: "issue", type: "comment", author_type: "member" }]);
  mocks.getChatSession.mockResolvedValue({ id: "chat", workspace_id: "workspace", creator_id: "viewer" });
  mocks.listChatMessages.mockResolvedValue([{ id: "reply", chat_session_id: "chat", role: "assistant" }]);
});

describe("selection source restoration authority", () => {
  it("uses the captured workspace and abort signal, returning only access authority", async () => {
    expect(await check()).toBe(true);
    expect(mocks.getIssue).toHaveBeenCalledWith("issue", { workspaceId: "workspace", signal: expect.any(AbortSignal) });
  });
  it("rejects foreign workspace entities and excluded collaboration issues", async () => {
    mocks.getIssue.mockResolvedValueOnce({ id: "issue", workspace_id: "foreign" });
    expect(await check()).toBe(false);
    mocks.getIssue.mockResolvedValueOnce({ id: "issue", workspace_id: "workspace", collaboration: {} });
    expect(await check()).toBe(false);
  });
  it("requires the source comment to exist and remain an ordinary comment", async () => {
    const op = { ...operation, excerpt: { ...operation.excerpt, source: { kind: "issue_comment" as const, issueId: "issue", commentId: "comment" } } };
    expect(await check(op)).toBe(true);
    mocks.listComments.mockResolvedValueOnce([]);
    expect(await check(op)).toBe(false);
    mocks.listComments.mockResolvedValueOnce([{ id: "comment", issue_id: "issue", type: "comment", author_type: "system" }]);
    expect(await check(op)).toBe(false);
  });
  it("checks private session ownership and persisted assistant source identity", async () => {
    const op = { ...operation, excerpt: { ...operation.excerpt, source: { kind: "chat_reply" as const, sessionId: "chat", messageId: "reply" } } };
    expect(await check(op)).toBe(true);
    mocks.getChatSession.mockResolvedValueOnce({ id: "chat", workspace_id: "workspace", creator_id: "other" });
    expect(await check(op)).toBe(false);
    mocks.listChatMessages.mockResolvedValueOnce([{ id: "reply", chat_session_id: "chat", role: "user" }]);
    expect(await check(op)).toBe(false);
  });
  it("refuses old credentials before the request and late identity changes", async () => {
    mocks.current.mockReturnValueOnce(false);
    await expect(check()).rejects.toMatchObject({ name: "AbortError" });
    expect(mocks.getIssue).not.toHaveBeenCalled();
    mocks.getIssue.mockImplementationOnce(async () => {
      mocks.getSessionScope.mockReturnValue("new-session");
      return { id: "issue", workspace_id: "workspace" };
    });
    await expect(check()).rejects.toMatchObject({ name: "AbortError" });
  });
  it("replaces cached authority after denial and does not revive it on a later transient failure", async () => {
    const client = new QueryClient();
    const options = selectionSourceAccessOptions(operation);
    expect(await client.fetchQuery(options)).toBe(true);
    mocks.getIssue.mockRejectedValueOnce(new ApiError("denied", 403, "Forbidden"));
    expect(await client.fetchQuery(options)).toBe(false);
    mocks.getIssue.mockRejectedValueOnce(new ApiError("temporary", 500, "Server Error"));
    await expect(client.fetchQuery(options)).rejects.toMatchObject({ status: 500 });
    expect(client.getQueryData(options.queryKey)).toBe(false);
  });
  it("retains cached authority for transient failures so the existing draft stays mounted", async () => {
    const client = new QueryClient();
    const options = selectionSourceAccessOptions(operation);
    await client.fetchQuery(options);
    mocks.getIssue.mockRejectedValueOnce(new ApiError("temporary", 500, "Server Error"));
    await expect(client.fetchQuery(options)).rejects.toMatchObject({ status: 500 });
    expect(client.getQueryData(options.queryKey)).toBe(true);
  });
  it("propagates access failure without treating cached data as permission", async () => {
    mocks.getIssue.mockRejectedValueOnce(new Error("access denied"));
    await expect(check()).rejects.toThrow("access denied");
    expect(selectionSourceAccessOptions(operation).retry).toBe(false);
  });
});
