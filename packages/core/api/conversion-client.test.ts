// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
import fixtures from "../collaboration/conversion-fixtures.json";
const { source_workspace_id: source, issue_id: issue, actor_user_id: actor } = fixtures.options;
const request = fixtures.absent.request_id;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());
it.each([
  [fixtures.absent, 404, true], [{ code: "operation_not_found" }, 404, false],
  [fixtures.absent, 200, false], [fixtures.incomplete, 202, true], [fixtures.incomplete, 200, false],
  [fixtures.rejected, 200, true], [fixtures.rejected, 409, false],
  [{ ...fixtures.absent, request_id: issue }, 404, false],
])("classifies result status and envelope together %#", async (body, status, accepted) => {
  const fetcher = vi.fn().mockResolvedValue(json(body, status)); vi.stubGlobal("fetch", fetcher);
  const result = await new ApiClient("https://server.test").getCollaborationConversionResult(source, issue, request);
  expect(result !== null).toBe(accepted);
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0]?.[1].method ?? "GET").toBe("GET");
  expect(new Headers(fetcher.mock.calls[0]?.[1].headers).get("X-Workspace-ID")).toBe(source);
});
it("validates malformed capability, wrong source, and snapshot identity", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ ...fixtures.options, human_delivery_version: 2 }))
    .mockResolvedValueOnce(json({ ...fixtures.options, source_workspace_id: actor }))
    .mockResolvedValueOnce(json({ ...fixtures.materials[0], snapshot_token: "other" })); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://server.test");
  expect(await api.getCollaborationConversionOptions(source, issue)).toBeNull();
  expect(await api.getCollaborationConversionOptions(source, issue)).toBeNull();
  expect(await api.getCollaborationConversionMaterials(source, issue, "snapshot-ready", "description")).toBeNull();
});
it("keeps 503, generic 403 and bad JSON as uncertain errors", async () => {
  for (const response of [json({ code: "storage_unavailable" }, 503), json({ code: "not_found" }, 403), new Response("broken", { status: 200 })]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(new ApiClient("https://server.test").getCollaborationConversionResult(source, issue, request)).rejects.toThrow();
  }
});
it("refuses a late receipt after credentials change", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
  const api = new ApiClient("https://server.test");
  const promise = api.getCollaborationConversionResult(source, issue, request);
  api.setToken("different"); finish(json(fixtures.successes[0]));
  await expect(promise).rejects.toMatchObject({ name: "AbortError" });
});
it("sends exactly the frozen preparation target, key and decimal revision", async () => {
  const fetcher = vi.fn().mockResolvedValue(json(fixtures.successes[1])); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://server.test");
  await api.postCollaborationConversion(source, issue, request, { kind: "preparation_advance", preparationId: fixtures.preparation.preparation_id, input: { expected_preparation_revision: "9007199254740993" } });
  const [url, init] = fetcher.mock.calls[0]!;
  expect(url).toContain(`/preparations/${fixtures.preparation.preparation_id}/advance`);
  expect(new Headers(init.headers).get("Idempotency-Key")).toBe(request);
  expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  expect(new Headers(init.headers).get("X-Workspace-ID")).toBe(source);
  expect(JSON.parse(init.body)).toEqual({ expected_preparation_revision: "9007199254740993" });
});
