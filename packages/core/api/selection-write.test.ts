// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient, CommentWriteUnconfirmedError } from "./client";

vi.mock("../platform/workspace-storage", async (original) => ({
  ...await original<typeof import("../platform/workspace-storage")>(),
  getCurrentSlug: () => "different-workspace",
}));
afterEach(() => vi.unstubAllGlobals());
const workspaceId = "11111111-1111-4111-8111-111111111111";
const issueId = "22222222-2222-4222-8222-222222222222";
const commentId = "33333333-3333-4333-8333-333333333333";
const key = "44444444-4444-4444-8444-444444444444";
const agentId = "55555555-5555-4555-8555-555555555555";
const taskId = "66666666-6666-4666-8666-666666666666";
const at = "2026-12-09T02:00:00Z";
const content = "/note Selected material";
const target = { target_type: "agent", target_id: agentId, status: "queued", reason_code: "queued", task_id: taskId, executing_agent_id: agentId };
const receipt = { key, state: "recorded", comment_id: commentId, targets: [] };
const comment = { id: commentId, issue_id: issueId, author_type: "member", author_id: agentId, content, type: "comment", parent_id: null, reactions: [], attachments: [], created_at: at, updated_at: at, resolved_at: null, resolved_by_type: null, resolved_by_id: null };
const issue = { id: issueId, workspace_id: workspaceId, number: 1, identifier: "MUL-1", title: "Selected task", description: null, status: "backlog", priority: "none", assignee_type: null, assignee_id: null, creator_type: "member", creator_id: agentId, parent_issue_id: null, project_id: null, position: 0, start_date: null, due_date: null, metadata: {}, created_at: at, updated_at: at };
const session = { id: commentId, workspace_id: workspaceId, agent_id: agentId, creator_id: agentId, title: "Question", status: "active", created_at: at, updated_at: at };
const send = { message_id: key, task_id: taskId, created_at: at, queued: true };
function respond(body: unknown, status = 200) {
  const mock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", mock);
  return mock;
}
function post(client: ApiClient, options = {}) {
  return client.createComment(issueId, content, undefined, undefined, undefined, undefined, { workspaceId, idempotencyKey: key, ...options });
}

describe("selection comment writes and durable receipts", () => {
  it("pins the workspace, keeps the original key and does not infer execution from empty targets", async () => {
    const request = respond({ ...comment, delegation_receipt: receipt }, 201);
    const result = await post(new ApiClient("https://api.example.test"));
    expect(result.delegation_receipt).toEqual(receipt);
    expect(result.trigger_outcomes).toBeUndefined();
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe(`https://api.example.test/api/issues/${issueId}/comments`);
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Workspace-ID")).toBe(workspaceId);
    expect(headers.get("X-Workspace-Slug")).toBe("");
    expect(headers.get("Idempotency-Key")).toBe(key);
    expect(JSON.parse(String(init?.body))).toEqual({ content, type: "comment" });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("keeps target admission identity and sampled runtime observation", async () => {
    const admission = { ...target, runtime_observation: { status: "offline", observed_at: at } };
    respond({ ...comment, trigger_outcomes: [admission], delegation_receipt: { ...receipt, targets: [admission] } });
    expect((await post(new ApiClient(""))).trigger_outcomes).toEqual([admission]);
  });
  it.each([
    {}, { ...comment, issue_id: key }, { ...comment, id: "" },
    { ...comment, delegation_receipt: { ...receipt, key: agentId } },
    { ...comment, delegation_receipt: { ...receipt, comment_id: agentId } },
    { ...comment, delegation_receipt: { ...receipt, targets: [{ ...target, task_id: undefined }] } },
    { ...comment, delegation_receipt: { ...receipt, targets: [{ ...target, executing_agent_id: undefined }] } },
    { ...comment, delegation_receipt: { ...receipt, targets: [target, target] } },
    { ...comment, delegation_receipt: receipt, trigger_outcomes: [{ target_id: agentId }] },
    { ...comment, delegation_receipt: receipt, trigger_outcomes: [target] },
  ])("rejects unusable or mismatched successful writes without retry", async (body) => {
    const request = respond(body);
    await expect(post(new ApiClient(""))).rejects.toBeInstanceOf(CommentWriteUnconfirmedError);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("retains a safe comment ID when an old server saved it without the requested receipt", async () => {
    respond(comment);
    await expect(post(new ApiClient(""))).rejects.toMatchObject({ commentId, issueId });
  });
  it("accepts missing optional outcome fields for a strict unkeyed attachment write", async () => {
    const request = respond(comment);
    const result = await new ApiClient("").createComment(issueId, content, undefined, undefined, [key], undefined, { workspaceId, requireValidResult: true });
    expect(result.id).toBe(commentId);
    expect(result.delegation_receipt).toBeUndefined();
    expect(new Headers(request.mock.calls[0]![1]?.headers).get("Idempotency-Key")).toBeNull();
  });
  it.each(["not-a-key", "00000000-0000-0000-0000-000000000000", key.toUpperCase().replace("4444", "ABCD")])("refuses invalid keys before writing", async (idempotencyKey) => {
    const request = respond(comment);
    await expect(post(new ApiClient(""), { idempotencyKey })).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it("refuses keyed attachments before sending any POST", async () => {
    const request = respond(comment);
    await expect(new ApiClient("").createComment(issueId, content, undefined, undefined, [agentId], undefined, { workspaceId, idempotencyKey: key })).rejects.toThrow("attachments");
    expect(request).not.toHaveBeenCalled();
  });
  it("reads the original receipt only and preserves unknown and future states", async () => {
    for (const state of ["unknown", "future_state"]) {
      const body = { ...receipt, state, targets: [{ target_type: "agent", target_id: agentId, status: "unknown", reason_code: "dispatch_unconfirmed" }] };
      const request = respond(body);
      expect(await new ApiClient("").getCommentDelegationReceipt(issueId, key, { workspaceId, commentId })).toEqual(body);
      expect(request.mock.calls[0]![0]).toBe(`/api/issues/${issueId}/delegation-receipts/${key}`);
      expect(request.mock.calls[0]![1]?.method ?? "GET").toBe("GET");
      expect(new Headers(request.mock.calls[0]![1]?.headers).get("X-Workspace-ID")).toBe(workspaceId);
    }
  });
  it.each([{ ...receipt, key: agentId }, { ...receipt, comment_id: agentId }, { ...receipt, targets: null }])("rejects a wrong or malformed recovered receipt", async (body) => {
    respond(body);
    await expect(new ApiClient("").getCommentDelegationReceipt(issueId, key, { workspaceId, commentId })).rejects.toThrow();
  });
  it("does not resend after receipt 404 or write response loss", async () => {
    const request = respond({ error: "not found" }, 404);
    await expect(new ApiClient("").getCommentDelegationReceipt(issueId, key, { workspaceId })).rejects.toMatchObject({ status: 404 });
    expect(request).toHaveBeenCalledTimes(1);
    request.mockRejectedValueOnce(new TypeError("connection lost"));
    await expect(post(new ApiClient(""))).rejects.toThrow("connection lost");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("rejects a stale identity before submission and a replaced identity after the response", async () => {
    const request = respond({ ...comment, delegation_receipt: receipt });
    const client = new ApiClient("");
    const sessionScope = client.getSessionScope();
    client.setToken("new-token");
    await expect(post(client, { sessionScope })).rejects.toMatchObject({ name: "AbortError" });
    expect(request).not.toHaveBeenCalled();
    request.mockImplementationOnce(async () => { client.setToken("later-token"); return new Response(JSON.stringify({ ...comment, delegation_receipt: receipt })); });
    await expect(post(client)).rejects.toMatchObject({ name: "AbortError" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("strict selection trigger preview", () => {
  it.each([{}, { agents: null }, { agents: [{ id: agentId }] }, { agents: [], blocked: [{}] }])("does not turn malformed data into permission to submit", async (body) => {
    respond(body);
    await expect(new ApiClient("").previewCommentTriggers(issueId, content, undefined, undefined, { workspaceId, requireValidResult: true })).rejects.toThrow();
  });
  it("accepts a confirmed empty note preview without claiming dispatch", async () => {
    const request = respond({ agents: [] });
    expect(await new ApiClient("").previewCommentTriggers(issueId, content, undefined, undefined, { workspaceId, requireValidResult: true })).toEqual({ agents: [] });
    expect(new Headers(request.mock.calls[0]![1]?.headers).get("X-Workspace-Slug")).toBe("");
  });
});

describe("selected issue and chat writes", () => {
  it("pins issue creation to the captured workspace", async () => {
    const request = respond(issue, 201);
    expect((await new ApiClient("").createIssue({ title: issue.title }, { workspaceId, requireValidResult: true })).id).toBe(issueId);
    expect(new Headers(request.mock.calls[0]![1]?.headers).get("X-Workspace-ID")).toBe(workspaceId);
  });
  it("rejects issue creation in another workspace", async () => {
    respond({ ...issue, workspace_id: key }, 201);
    await expect(new ApiClient("").createIssue({ title: issue.title }, { workspaceId, requireValidResult: true })).rejects.toThrow();
  });
  it("pins lazy session creation and validates the selected agent", async () => {
    const request = respond(session, 201);
    expect((await new ApiClient("").createChatSession({ agent_id: agentId }, "stale-slug", { workspaceId, requireValidResult: true })).id).toBe(commentId);
    expect(new Headers(request.mock.calls[0]![1]?.headers).get("X-Workspace-Slug")).toBe("");
    respond({ ...session, agent_id: key });
    await expect(new ApiClient("").createChatSession({ agent_id: agentId }, undefined, { workspaceId, requireValidResult: true })).rejects.toThrow();
  });
  it.each([{}, { ...session, id: "" }, { ...session, workspace_id: key }])("keeps malformed session creation unknown", async (body) => {
    const request = respond(body);
    await expect(new ApiClient("").createChatSession({ agent_id: agentId }, undefined, { workspaceId, requireValidResult: true })).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("pins send and retains accepted queue identity", async () => {
    const request = respond(send);
    expect(await new ApiClient("").sendChatMessage(commentId, "Question", undefined, { workspaceId, requireValidResult: true })).toMatchObject(send);
    expect(new Headers(request.mock.calls[0]![1]?.headers).get("X-Workspace-ID")).toBe(workspaceId);
  });
  it("retains safe issue and session identities even when unrelated response fields are malformed", async () => {
    respond({ ...issue, title: null });
    await expect(new ApiClient("").createIssue({ title: issue.title }, { workspaceId, requireValidResult: true }))
      .rejects.toMatchObject({ entityId: issueId });
    respond({ ...session, created_at: "bad-time" });
    await expect(new ApiClient("").createChatSession({ agent_id: agentId }, undefined, { workspaceId, requireValidResult: true }))
      .rejects.toMatchObject({ entityId: commentId });
  });
  it("does not accept a malformed queue flag or replay the message", async () => {
    const request = respond({ ...send, queued: "yes" });
    await expect(new ApiClient("").sendChatMessage(commentId, "Question", undefined, { workspaceId, requireValidResult: true }))
      .rejects.toMatchObject({ entityId: key, taskId });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("selection source reads", () => {
  it("captures workspace and signal for source access checks", async () => {
    const client = new ApiClient("");
    const controller = new AbortController();
    const request = respond([]);
    await client.listComments(issueId, { workspaceId, signal: controller.signal });
    await client.listChatMessages(commentId, { workspaceId, signal: controller.signal });
    for (const [, init] of request.mock.calls) {
      expect(new Headers(init?.headers).get("X-Workspace-ID")).toBe(workspaceId);
      expect(new Headers(init?.headers).get("X-Workspace-Slug")).toBe("");
      expect(init?.signal).toBeDefined();
    }
    respond(session);
    expect((await client.getChatSession(commentId, { workspaceId })).id).toBe(commentId);
  });
  it("does not convert malformed candidate reads into a valid empty directory", async () => {
    respond({});
    await expect(new ApiClient("").listIssues({ workspace_id: workspaceId }, { workspaceId, requireValidResult: true })).rejects.toThrow();
  });
});
