// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSelectionActionStore } from "../selection-actions/store";
import { composeSelectionContent } from "../selection-actions/reference";
import type { SelectionOperation, SelectionScope } from "../selection-actions/types";
import type { StorageAdapter } from "../types/storage";

const h = vi.hoisted(() => ({
  create: vi.fn(), send: vi.fn(), get: vi.fn(),
  identity: { server: "server", viewerId: "viewer", workspaceId: "workspace" },
  apiScope: "server:viewer",
}));
vi.mock("../api", () => ({
  api: { createChatSession: h.create, sendChatMessage: h.send, getChatSession: h.get, getSessionScope: () => h.apiScope },
  ApiError: class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } },
  WriteResponseUnconfirmedError: class WriteResponseUnconfirmedError extends Error { constructor(readonly entityId?: string) { super("unknown"); } },
}));
let store: ReturnType<typeof createSelectionActionStore>;
let storage: StorageAdapter;
vi.mock("../selection-actions", async () => ({
  ...(await import("../selection-actions/reference")),
  useSelectionActionStore: { getState: () => store.getState() },
  isSelectionScopeCurrent: (scope: SelectionScope) => store.getState().isCurrent(scope),
}));
import { ApiError, WriteResponseUnconfirmedError } from "../api";
import { sendSelectionQuestion } from "./selection-send";
const session = { id: "session", workspace_id: "workspace", agent_id: "agent", status: "active" };
let op: SelectionOperation;
const send = () => sendSelectionQuestion({ operation: store.getState().operation!, agentId: "agent", question: "What changed?", title: "What changed?", onSession: vi.fn(), verifySession: h.get });

beforeEach(async () => {
  vi.clearAllMocks();
  h.identity = { server: "server", viewerId: "viewer", workspaceId: "workspace" }; h.apiScope = "server:viewer";
  const data = new Map<string, string>();
  storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: (key) => { data.delete(key); } };
  store = createSelectionActionStore({ storage, getIdentity: () => h.identity, makeId: () => "op" });
  const scope = store.getState().captureScope()!;
  await store.getState().hydrate(scope);
  op = store.getState().begin("ask", { version: 1, text: "/note\n[@Agent](mention://agent/aaaa)", label: "source", source: { kind: "issue_description", issueId: "issue" }, capturedAt: "now", visibility: "workspace" }, scope)!;
  store.getState().update(op.id, scope, { targetId: "agent" });
  h.create.mockResolvedValue(session); h.get.mockResolvedValue(session);
  h.send.mockResolvedValue({ message_id: "message", task_id: "task", created_at: "now" });
});

describe("selection question chat recovery", () => {
  it("does not create a session or send a message when the submitting marker cannot persist", async () => {
    storage.setItem = () => { throw new Error("quota"); };
    expect(await send()).toBeNull();
    expect(h.create).not.toHaveBeenCalled();
    expect(h.send).not.toHaveBeenCalled();
    expect(store.getState().operation?.status).toBe("draft");
    expect(store.getState().persistenceError).toBe(true);
  });
  it("creates lazily, binds the session before sending, and carries only question plus excerpt", async () => {
    expect(h.create).not.toHaveBeenCalled();
    h.send.mockImplementation(async () => {
      expect(store.getState().operation?.sessionId).toBe("session");
      return { message_id: "message", task_id: "task", created_at: "now" };
    });
    const result = await send();
    expect(result?.content).toBe(composeSelectionContent(op.excerpt, "What changed?"));
    expect(h.create).toHaveBeenCalledWith({ agent_id: "agent", title: "What changed?", project_id: null }, undefined,
      { workspaceId: "workspace", sessionScope: "server:viewer", requireValidResult: true });
    expect(h.send.mock.calls[0]?.[1]).not.toContain("mention://");
  });
  it("reuses the created session after a definite first-message rejection", async () => {
    h.send.mockRejectedValueOnce(new ApiError("denied", 403, "Forbidden"));
    await send();
    expect(store.getState().operation).toMatchObject({ status: "draft", sessionId: "session" });
    await send();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.get).toHaveBeenCalledWith("session");
    expect(h.send).toHaveBeenCalledTimes(2);
  });
  it("blocks repeat creation after a lost create response, preserving any confirmed identity", async () => {
    h.create.mockRejectedValue(new WriteResponseUnconfirmedError("known-session"));
    await send(); await send();
    expect(store.getState().operation).toMatchObject({ status: "unknown", sessionId: "known-session" });
    expect(h.create).toHaveBeenCalledTimes(1); expect(h.send).not.toHaveBeenCalled();
  });
  it("retains the known session and refuses replay after a lost message response", async () => {
    h.send.mockRejectedValue(new TypeError("network lost"));
    await send(); await send();
    expect(store.getState().operation).toMatchObject({ status: "unknown", sessionId: "session", execution: "unconfirmed" });
    expect(h.create).toHaveBeenCalledTimes(1); expect(h.send).toHaveBeenCalledTimes(1);
  });
  it("does not create a replacement when the known session is deleted", async () => {
    store.getState().update(op.id, op.scope, { sessionId: "session" });
    h.get.mockRejectedValue(new ApiError("gone", 404, "Not Found"));
    await send();
    expect(store.getState().operation?.sessionId).toBe("session");
    expect(h.create).not.toHaveBeenCalled(); expect(h.send).not.toHaveBeenCalled();
  });
  it.each(["server", "viewerId", "workspaceId"] as const)("fences a late session creation after %s changes", async (field) => {
    h.create.mockImplementation(async () => { h.identity = { ...h.identity, [field]: "other" }; return session; });
    expect(await send()).toBeNull(); expect(h.send).not.toHaveBeenCalled();
  });
  it("keeps session creation single-flight across duplicate explicit sends", async () => {
    let release!: (value: typeof session) => void;
    h.create.mockReturnValue(new Promise((resolve) => { release = resolve; }));
    const first = send(); expect(await send()).toBeNull();
    release(session); await first;
    expect(h.create).toHaveBeenCalledTimes(1); expect(h.send).toHaveBeenCalledTimes(1);
  });
});
