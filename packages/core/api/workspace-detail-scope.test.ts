// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./client";

vi.mock("../platform/workspace-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("../platform/workspace-storage")>(),
  getCurrentSlug: () => "unrelated-workspace",
}));
afterEach(() => vi.unstubAllGlobals());

const workspaceId = "11111111-1111-4111-8111-111111111111";
const options = { workspaceId };

describe("ordinary inbox detail workspace requests", () => {
  it.each([
    ["read", (client: ApiClient) => client.markInboxRead("notification", options)],
    ["unread", (client: ApiClient) => client.markInboxUnread("notification", options)],
    ["archive", (client: ApiClient) => client.archiveInbox("notification", options)],
    ["restore", (client: ApiClient) => client.unarchiveInbox("notification", options)],
    ["timeline", (client: ApiClient) => client.listTimeline("issue", options)],
    ["subscribers", (client: ApiClient) => client.listIssueSubscribers("issue", options)],
    ["comment", (client: ApiClient) => client.createComment("issue", "hello", undefined, undefined, undefined, undefined, options)],
    ["reaction", (client: ApiClient) => client.addReaction("comment", "👍", options)],
    ["subscription", (client: ApiClient) => client.subscribeToIssue("issue", "user", "member", options)],
    ["tasks", (client: ApiClient) => client.listTasksByIssue("issue", options)],
    ["rerun", (client: ApiClient) => client.rerunIssue("issue", "task", options)],
    ["attachments", (client: ApiClient) => client.listAttachments("issue", options)],
  ])("%s captures workspace and clears any ambient slug", async (_name, read) => {
    const request = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", request);
    await read(new ApiClient("https://example.test"));
    const headers = new Headers(request.mock.calls[0]?.[1]?.headers);
    expect(headers.get("X-Workspace-ID")).toBe(workspaceId);
    expect(headers.get("X-Workspace-Slug")).toBe("");
  });

  it("sends the captured workspace for agent task snapshots", async () => {
    const request = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", request);

    await new ApiClient("https://example.test").getAgentTaskSnapshot(options);

    expect(request.mock.calls[0]?.[0]).toBe("https://example.test/api/agent-task-snapshot");
    const headers = new Headers(request.mock.calls[0]?.[1]?.headers);
    expect(headers.get("X-Workspace-ID")).toBe(workspaceId);
    expect(headers.get("X-Workspace-Slug")).toBe("");
  });
});
