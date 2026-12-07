// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { ApiClient, ApiError } from "./client";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const record = { projection_version: 1, task_id: id(3), projection_checked_at: "2026-12-07T00:00:00Z", valid_until: "2026-12-07T00:00:30Z", next_expiry_at: null, record_state: "not_recorded", preparations: [] };
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("sends explicit workspace with no-store and no candidate protocol header", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(record)));vi.stubGlobal("fetch", fetcher);
  await expect(new ApiClient("https://server.example").getTaskKnowledgePreparation(id(1),id(2),id(3))).resolves.toEqual(record);
  const [url, init] = fetcher.mock.calls[0]!;expect(url).toContain(`/api/issues/${id(2)}/tasks/${id(3)}/knowledge-preparation`);
  const headers = new Headers(init.headers);expect(headers.get("X-Workspace-ID")).toBe(id(1));expect(headers.get("X-Workspace-Slug")).toBe("");expect(headers.get("X-Multica-Knowledge-Version")).toBeNull();expect(init.cache).toBe("no-store");
});
it("distinguishes an absent endpoint from structured current denial", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response("not found",{status:404})).mockResolvedValueOnce(new Response(JSON.stringify({code:"not_found"}),{status:404}));vi.stubGlobal("fetch",fetcher);
  const api=new ApiClient("https://server.example");await expect(api.getTaskKnowledgePreparation(id(1),id(2),id(3))).resolves.toBeNull();await expect(api.getTaskKnowledgePreparation(id(1),id(2),id(3))).rejects.toBeInstanceOf(ApiError);
});
it.each([{...record,manifest:"PRIVATE_MANIFEST"},{...record,next_expiry_at:undefined},{...record,task_id:id(8)},{...record,projection_version:9}])("rejects malformed/private material without quoting it", async value => {
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify(value))));
  await expect(new ApiClient("https://server.example").getTaskKnowledgePreparation(id(1),id(2),id(3))).rejects.toThrow("Knowledge preparation response is unavailable");
});
it("rejects an old account's late response",async()=>{
 let finish!:(r:Response)=>void;vi.stubGlobal("fetch",vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve;})));
 const api=new ApiClient("https://server.example");const pending=api.getTaskKnowledgePreparation(id(1),id(2),id(3));api.setToken("different-account");finish(new Response(JSON.stringify(record)));await expect(pending).rejects.toMatchObject({name:"AbortError"});
});
it("never logs private error material from this endpoint",async()=>{
 const logger={debug:vi.fn(),info:vi.fn(),warn:vi.fn(),error:vi.fn()};const secret="PRIVATE_REFERENCE_AND_CREDENTIAL";
 vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response(JSON.stringify({code:"not_found",error:secret}),{status:404})));
 await expect(new ApiClient("https://server.example",{logger}).getTaskKnowledgePreparation(id(1),id(2),id(3))).rejects.toBeInstanceOf(ApiError);
 expect(JSON.stringify([...logger.debug.mock.calls,...logger.info.mock.calls,...logger.warn.mock.calls,...logger.error.mock.calls])).not.toContain(secret);
});
