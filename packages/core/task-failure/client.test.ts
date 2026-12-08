// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { ApiClient, ApiError } from "../api/client";
const response = { task_id: "task", status: "failed", diagnostic: null, task: { id: "task" } };
afterEach(() => vi.unstubAllGlobals());
it("captures workspace and bypasses HTTP caching for current authorization", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(response)));
  vi.stubGlobal("fetch", fetcher);
  const result = await new ApiClient("https://example.test").getFailureDiagnostic("task", "workspace");
  expect(result.diagnostic).toBeNull();
  const [url, init] = fetcher.mock.calls[0]!;
  expect(url).toBe("https://example.test/api/tasks/task/failure-diagnostic");
  const headers = new Headers(init.headers);
  expect(headers.get("X-Workspace-ID")).toBe("workspace");
  expect(headers.get("X-Workspace-Slug")).toBe("");
  expect(init.cache).toBe("no-store");
});
it.each([{}, { version: 99, raw_message: "future" }, "bad"])("drops an invalid optional diagnostic without losing the authorized task", async (diagnostic) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...response, diagnostic }))));
  const result = await new ApiClient("https://example.test").getFailureDiagnostic("task", "workspace");
  expect(result.task.id).toBe("task"); expect(result.diagnostic).toBeNull();
});
it("rejects mismatched task envelopes", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...response, task: { id: "other" } }))));
  await expect(new ApiClient("https://example.test").getFailureDiagnostic("task", "workspace")).rejects.toThrow("Invalid failure diagnostic response");
});
it("does not fall back to a broader endpoint after a 404", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response("not found", { status: 404 })); vi.stubGlobal("fetch", fetcher);
  await expect(new ApiClient("https://example.test").getFailureDiagnostic("task", "workspace")).rejects.toBeInstanceOf(ApiError);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects a previous account's late diagnostic response", async () => {
  let resolve!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
  const api = new ApiClient("https://example.test");
  const request = api.getFailureDiagnostic("task", "workspace");
  api.setToken("different-account"); resolve(new Response(JSON.stringify(response)));
  await expect(request).rejects.toMatchObject({ name: "AbortError" });
});
