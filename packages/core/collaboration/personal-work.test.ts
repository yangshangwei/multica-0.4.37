// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiClient, ApiError, setApiInstance } from "../api";
import { collaborationScope, collaborationIssueAccessDenied } from "./access";
import { executePersonalWorkCreation, personalWorkIssueOptions, personalWorkSourceOptions } from "./personal-work";
import { readPersonalWorkCreations, type PersonalWorkCreationDraft } from "./personal-work-draft";
import type { StorageAdapter } from "../types/storage";
const auth = vi.hoisted(() => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }));
vi.mock("../auth", () => ({ useAuthStore: { getState: () => auth } }));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const clients: QueryClient[] = [];
function setup() {
  const api = new ApiClient("https://server.example"); setApiInstance(api);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
  const scope = collaborationScope(auth.user.id), items = new Map<string, string>();
  const storage: StorageAdapter = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); }, removeItem: (key) => { items.delete(key); }, keys: () => [...items.keys()] };
  const draft: PersonalWorkCreationDraft = { kind: "request", scope: { server: scope.server, userId: scope.userId, issueId: id(2) }, createdAt: 1,
    input: { request_id: id(5), target_workspace_id: id(3), agent_id: id(6), title: "Confirmed", description: "Exact text", status: "todo", priority: "none", allow_duplicate: false,
      expected_collaboration_revision: "1", expected_lifecycle_epoch: "1", expected_participant_epoch: "1", expected_account_epoch: "1" } };
  return { api, client, scope, storage, draft };
}
afterEach(() => { for (const client of clients.splice(0)) client.clear(); vi.restoreAllMocks(); });
it("keeps frozen intent across timeout and absent recovery, refusing replacement input", async () => {
  const { api, client, scope, storage, draft } = setup();
  const post = vi.spyOn(api, "createPersonalWorkIssue").mockRejectedValue(new TypeError("Connection lost"));
  const get = vi.spyOn(api, "getPersonalWorkCreation").mockResolvedValue(null);
  await expect(executePersonalWorkCreation(client, scope, draft, false, storage)).rejects.toThrow();
  await expect(executePersonalWorkCreation(client, scope, draft, true, storage)).rejects.toThrow();
  expect(readPersonalWorkCreations(draft.scope, storage)).toEqual([draft]);
  await expect(executePersonalWorkCreation(client, scope, { ...draft, input: { ...draft.input, request_id: id(9) } }, false, storage)).rejects.toThrow();
  expect(post).toHaveBeenCalledOnce(); expect(get).toHaveBeenCalledOnce();
});
it("recovers original request without POST and accepts a deleted target without creating a replacement", async () => {
  const { api, client, scope, storage, draft } = setup();
  const post = vi.spyOn(api, "createPersonalWorkIssue");
  vi.spyOn(api, "getPersonalWorkCreation").mockResolvedValue({ personal_work_issue_version: 1, state: "unavailable", request_id: draft.input.request_id });
  expect(await executePersonalWorkCreation(client, scope, draft, true, storage)).toMatchObject({ state: "unavailable" });
  expect(post).not.toHaveBeenCalled(); expect(readPersonalWorkCreations(draft.scope, storage)).toEqual([]);
});
it("private-association denial hides only the entry, preserving independent human issue access", async () => {
  const { api, client, scope } = setup();
  vi.spyOn(api, "getPersonalWorkIssue").mockRejectedValue(new ApiError("Hidden", 404, "Not found"));
  expect(await client.fetchQuery(personalWorkIssueOptions(client, scope, id(2)))).toBeNull();
  expect(collaborationIssueAccessDenied(client, scope, id(2))).toBe(false);
});
it("allows correcting a permanently stale input only after current authority proves no association", async () => {
  const { api, client, scope, storage, draft } = setup();
  vi.spyOn(api, "createPersonalWorkIssue").mockRejectedValue(new ApiError("Stale", 409, "Conflict", { code: "stale_revision" }));
  vi.spyOn(api, "getPersonalWorkCreation").mockResolvedValue(null);
  const get = vi.spyOn(api, "getPersonalWorkIssue").mockResolvedValue(null);
  await expect(executePersonalWorkCreation(client, scope, draft, false, storage)).rejects.toThrow();
  expect(readPersonalWorkCreations(draft.scope, storage)).toEqual([draft]);
  get.mockResolvedValue({ personal_work_issue_version: 1, state: "create" });
  await expect(executePersonalWorkCreation(client, scope, draft, false, storage)).rejects.toThrow();
  expect(readPersonalWorkCreations(draft.scope, storage)).toEqual([]);
});
it("retains the original intent on a transient target permission refusal", async () => {
  const { api, client, scope, storage, draft } = setup();
  vi.spyOn(api, "createPersonalWorkIssue").mockRejectedValue(new ApiError("Target unavailable", 403, "Forbidden", { code: "target_unavailable" }));
  await expect(executePersonalWorkCreation(client, scope, draft, false, storage)).rejects.toThrow();
  expect(readPersonalWorkCreations(draft.scope, storage)).toEqual([draft]);
});
it("partitions reverse queries by viewer, endpoint session and target workspace", () => {
  const { client, scope } = setup();
  const base = personalWorkSourceOptions(client, scope, id(3), id(4)).queryKey;
  expect(personalWorkSourceOptions(client, { ...scope, userId: id(9) }, id(3), id(4)).queryKey).not.toEqual(base);
  expect(personalWorkSourceOptions(client, { ...scope, apiScope: "new-server" }, id(3), id(4)).queryKey).not.toEqual(base);
  expect(personalWorkSourceOptions(client, scope, id(9), id(4)).queryKey).not.toEqual(base);
});
it("does not expose a late private mapping after credential replacement", async () => {
  const { api, client, scope } = setup();
  let finish!: (value: { personal_work_issue_version: 1; state: "create" }) => void;
  vi.spyOn(api, "getPersonalWorkIssue").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const pending = client.fetchQuery(personalWorkIssueOptions(client, scope, id(2)));
  api.setToken("other-account"); finish({ personal_work_issue_version: 1, state: "create" });
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});
