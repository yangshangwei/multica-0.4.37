// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, onlineManager } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "../api";
import { collaborationScope } from "../collaboration/access";
import { expireKnowledgeProjections } from "../collaboration/knowledge-cache";
import { taskKnowledgeKey, taskKnowledgePreparationOptions } from "./task-knowledge-queries";
import type { TaskKnowledgePreparationView } from "./task-knowledge-schema";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const disposals: (() => void)[] = [];
beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] }); onlineManager.setOnline(true); });
afterEach(() => { disposals.splice(0).forEach((f) => f()); vi.useRealTimers(); vi.restoreAllMocks(); });
function setup() {
  const api = new ApiClient("https://server.example"); setApiInstance(api); const scope = collaborationScope(id(1));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const options = { ...taskKnowledgePreparationOptions(client, scope, id(2), id(3), id(4)), gcTime: Infinity };
  const value: TaskKnowledgePreparationView = { projection_version: 1, task_id: id(4), projection_checked_at: "2026-12-07T00:00:00Z", valid_until: "2026-12-07T00:00:30Z", next_expiry_at: null, record_state: "not_recorded", preparations: [] };
  disposals.push(() => { expireKnowledgeProjections(client, scope, false); client.clear(); });
  return { api, scope, client, options, value };
}
it("uses the shared erase scope while isolating workspace, task and viewer", async () => {
  const f = setup(); vi.spyOn(f.api, "getTaskKnowledgePreparation").mockResolvedValue(f.value);
  await f.client.fetchQuery(f.options); expect(f.client.getQueryData(f.options.queryKey)).toBeDefined();
  expect(taskKnowledgeKey(f.scope, id(8), id(3), id(4))).not.toEqual(f.options.queryKey);
  expireKnowledgeProjections(f.client, f.scope, false); expect(f.client.getQueryData(f.options.queryKey)).toBeUndefined();
});
it("does not revive private history from a response arriving after erasure", async () => {
  const f = setup(); let finish!: (v: TaskKnowledgePreparationView) => void;
  vi.spyOn(f.api, "getTaskKnowledgePreparation").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const read = f.client.fetchQuery(f.options).catch((e: unknown) => e);
  expireKnowledgeProjections(f.client, f.scope, false); finish(f.value); await read;
  expect(f.client.getQueryData(f.options.queryKey)).toBeUndefined();
});
it("expires even an inactive projection and refuses to retain it after refresh failure", async () => {
  const f = setup(); const get = vi.spyOn(f.api, "getTaskKnowledgePreparation").mockResolvedValue(f.value);
  await f.client.fetchQuery(f.options); await vi.advanceTimersByTimeAsync(30_001);
  expect(f.client.getQueryData(f.options.queryKey)).toBeUndefined();
  get.mockRejectedValue(new Error("offline")); await expect(f.client.fetchQuery(f.options)).rejects.toThrow();
  expect(f.client.getQueryData(f.options.queryKey)).toBeUndefined();
});
