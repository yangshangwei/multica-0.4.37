// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { ApiClient } from "./client";
const id = "00000000-0000-4000-8000-000000000001";
const input = { content: "Discussion", parent_id: null, suppressed_target_ids: [], target_versions: [], expected_lifecycle_epoch: "1", expected_participant_epoch: "1", expected_account_epoch: "1" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
afterEach(() => vi.unstubAllGlobals());
it.each([undefined, null, 0, 2, "1", true])("refuses old/invalid server contract %s before any collaboration mutation", async (version) => {
  const fetcher = vi.fn().mockResolvedValue(json({ human_delivery_version: version })); vi.stubGlobal("fetch", fetcher);
  const api = new ApiClient("https://old.example");
  await expect(api.createCollaborationComment(id, id, input)).rejects.toMatchObject({ status: 409, body: { code: "collaboration_server_upgrade_required" } });
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://old.example/api/collaboration/creation-options");
  expect(fetcher.mock.calls[0]?.[1].method ?? "GET").toBe("GET");
});
it("rechecks the contract after credentials change and never borrows prior account authority", async () => {
  const receipt = { protocol_version: 2, issue_id: id, status: 201, code: "comment_created", comment_id: id, comment_revision: "1", event_id: id, event_seq: "1", targets: [] };
  const fetcher = vi.fn().mockResolvedValueOnce(json({ human_delivery_version: 1 })).mockResolvedValueOnce(json(receipt)).mockResolvedValueOnce(json({}));
  vi.stubGlobal("fetch", fetcher); const api = new ApiClient("https://server.example");
  await api.createCollaborationComment(id, id, input);
  api.setToken("new-account-fixture");
  await expect(api.createCollaborationComment(id, id, input)).rejects.toMatchObject({ status: 409 });
  expect(fetcher.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
});

it.each([
  ["create", (api: ApiClient) => api.createCollaborationIssue(id, { source_workspace_id: id, title: "Human task" })],
  ["edit comment", (api: ApiClient) => api.editCollaborationComment(id, id, id, { content: "Edited", expected_comment_revision: "1" })],
  ["delete comment", (api: ApiClient) => api.deleteCollaborationComment(id, id, id, "1")],
  ["reaction", (api: ApiClient) => api.changeCollaborationDiscussion(id, id, { action: "add_reaction", commentId: null, emoji: "👍" })],
  ["memory", (api: ApiClient) => api.updateCollaborationMemory(id, id, { expected_version: "0", content: "Context" })],
  ["files", (api: ApiClient) => api.deliverCollaborationAttachments(id, id, { draft_id: id, attachment_ids: [id] })],
  ["upload", (api: ApiClient) => api.uploadCollaborationAttachment({ draft_id: id, issue_id: id }, id, new File(["human"], "result.txt"))],
  ["administrator", (api: ApiClient) => api.changeAdminCollaborationGate({ action: "open_creation", reason: "Human tasks" }, id)],
] as const)("blocks %s writes before any old-server mutation", async (_name, write) => {
  const fetcher = vi.fn().mockResolvedValue(json({})); vi.stubGlobal("fetch", fetcher);
  await expect(write(new ApiClient("https://old.example"))).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://old.example/api/collaboration/creation-options");
});

it("never sends a write when credentials change during the capability probe", async () => {
  let finish!: (response: Response) => void;
  const fetcher = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
  vi.stubGlobal("fetch", fetcher); const api = new ApiClient("https://server.example");
  const pending = api.createCollaborationComment(id, id, input);
  api.setToken("new-account-fixture"); finish(json({ human_delivery_version: 1 }));
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher).toHaveBeenCalledOnce();
});
