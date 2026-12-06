// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient, setApiInstance } from ".";
import { issueStatusListOptions } from "../issue-statuses/queries";
import { getCurrentSlug, getCurrentWsId, setCurrentWorkspace } from "../platform/workspace-storage";

const targetId = "00000000-0000-4000-8000-000000000003";
const clients: QueryClient[] = [];
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  setCurrentWorkspace(null, null);
  vi.unstubAllGlobals();
});

function queryClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  setApiInstance(new ApiClient("https://server.example"));
  return client;
}

describe("status catalog workspace transport", () => {
  it.each([null, "source-space"])("queries target UUID while ambient slug is %s", async (slug) => {
    setCurrentWorkspace(slug, slug ? "source-id" : null);
    const fetcher = vi.fn().mockResolvedValue(json({ statuses: [] }));
    vi.stubGlobal("fetch", fetcher);
    await queryClient().fetchQuery(issueStatusListOptions(targetId));
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://server.example/api/issue-statuses?include_archived=true");
    expect(new Headers(init.headers).get("X-Workspace-ID")).toBe(targetId);
    expect(new Headers(init.headers).get("X-Workspace-Slug")).toBe("");
    expect(getCurrentSlug()).toBe(slug);
    expect(getCurrentWsId()).toBe(slug ? "source-id" : null);
  });

  it("cancels the actual status transport with its Query", async () => {
    const fetcher = vi.fn().mockImplementation(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetcher);
    const client = queryClient();
    const options = issueStatusListOptions(targetId);
    const result = client.fetchQuery(options).catch(() => undefined);
    const signal = fetcher.mock.calls[0]?.[1].signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);
    await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    expect(signal.aborted).toBe(true);
    await result;
  });

  it("preserves ambient scope for callers that omit the new options", async () => {
    setCurrentWorkspace("source-space", "source-id");
    const fetcher = vi.fn().mockResolvedValue(json({ statuses: [] }));
    vi.stubGlobal("fetch", fetcher);
    await new ApiClient("https://server.example").listIssueStatuses();
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://server.example/api/issue-statuses");
    expect(new Headers(init.headers).get("X-Workspace-Slug")).toBe("source-space");
  });

  it.each([{}, null, { statuses: "invalid" }, { statuses: [] }])("keeps the built-in-compatible empty fallback", async (response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(response)));
    expect(await new ApiClient("https://server.example").listIssueStatuses(true, { workspaceId: targetId })).toMatchObject({ statuses: [] });
  });

  it("evicts the target cache on permission loss without evicting another workspace", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Forbidden" }, 403)));
    const client = queryClient();
    const options = issueStatusListOptions(targetId);
    const other = issueStatusListOptions("source-id");
    const snapshot = { statuses: [], categories: [], total: 0 };
    client.setQueryData(options.queryKey, snapshot);
    client.setQueryData(other.queryKey, snapshot);
    await expect(client.fetchQuery({ ...options, staleTime: 0 })).rejects.toMatchObject({ status: 403 });
    expect(client.getQueryData(options.queryKey)).toBeUndefined();
    expect(client.getQueryData(other.queryKey)).toEqual(snapshot);
  });
});
