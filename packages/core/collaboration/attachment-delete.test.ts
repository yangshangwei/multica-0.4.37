// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "../api";
import { collaborationScope } from "./access";
import { collaborationDraftAttachmentsOptions, deleteCollaborationDraftAttachment, prepareCollaborationUpload } from "./attachment";
import { clearCollaborationSourceAccess } from "./delivery-access";
import { finishCollaborationDeliveryDraft, newCollaborationDeliveryForm, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord, type CollaborationDeliveryForm } from "./delivery-draft";
import { prepareCollaborationCreation } from "./creation";
import { withHumanDeliveryContract } from "./test-server";

const actor = "00000000-0000-4000-8000-000000000001";
const source = "00000000-0000-4000-8000-000000000002";
const fileId = "00000000-0000-4000-8000-000000000003";
const otherFileId = "00000000-0000-4000-8000-000000000004";
const user = vi.hoisted(() => ({ id: "00000000-0000-4000-8000-000000000001" }));
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user }) } }));
const values = new Map<string, string>();
const storage = { keys: () => [...values.keys()], getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
const clients: QueryClient[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); values.clear(); vi.unstubAllGlobals(); user.id = actor; });

function setup() {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const client = new QueryClient(); clients.push(client);
  const form = { ...newCollaborationDeliveryForm({ ...scope, context: { kind: "creation", sourceWorkspaceId: source } }, "creation"),
    title: "Keep the draft", content: "Keep the description", selectedAttachmentIds: [fileId, otherFileId] };
  saveCollaborationDeliveryRecord(form, storage);
  const file = { id: fileId, draft_id: form.draftId, issue_id: null, intended_issue_id: null, source_workspace_id: source, uploader_user_id: actor,
    name: "wrong.pdf", content_type: "application/pdf", size_bytes: 1, version: "1", created_at: "2026-12-03T00:00:00Z", delivered_at: null };
  const key = collaborationDraftAttachmentsOptions(client, scope, form).queryKey;
  client.setQueryData(key, { draft_id: form.draftId, attachments: [file, { ...file, id: otherFileId, name: "keep.pdf" }] });
  return { client, scope, form, file, key };
}

it("awaits confirmed deletion, removes only that file and preserves newer draft edits", async () => {
  const { client, scope, form, file, key } = setup();
  let finish!: (response: Response) => void;
  const fetch = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const pending = deleteCollaborationDraftAttachment(client, scope, form, fileId, storage);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(fetch.mock.calls[0]![0]).toBe(`https://server.example/api/collaboration/attachments/drafts/${form.draftId}/${fileId}`);
  expect(fetch.mock.calls[0]![1].method).toBe("DELETE");
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, pendingAttachmentDeletions: [{ id: fileId, name: "wrong.pdf" }] }]);
  expect(client.getQueryData(key)).toMatchObject({ attachments: [file, expect.anything()] });
  saveCollaborationDeliveryRecord({ ...form, title: "Edited during deletion", pendingAttachmentDeletions: [{ id: fileId, name: "wrong.pdf" }] }, storage);
  finish(new Response(null, { status: 204 }));
  await pending;
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, title: "Edited during deletion", selectedAttachmentIds: [otherFileId] }]);
  expect(client.getQueryData(key)).toMatchObject({ attachments: [{ id: otherFileId }] });
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

it.each(["offline", "unexpected success", "missing route", "file forbidden"])("preserves draft and files after %s", async (failure) => {
  const { client, scope, form, key } = setup();
  const before = client.getQueryData(key);
  const fetch = vi.fn();
  if (failure === "offline") fetch.mockRejectedValueOnce(new TypeError("offline"));
  else fetch.mockResolvedValueOnce(failure === "unexpected success" ? json({ deleted: true }) : json({ code: "not_found" }, failure === "file forbidden" ? 403 : 404));
  const sourceChoice = { id: source, name: "Source", slug: "source" };
  fetch.mockResolvedValue(json({ human_delivery_version: 1, creation_enabled: true, sources: [sourceChoice], source: sourceChoice, max_attachment_bytes: 104857600 }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, storage)).rejects.toThrow();
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, pendingAttachmentDeletions: [{ id: fileId, name: "wrong.pdf" }] }]);
  expect(client.getQueryData(key)).toEqual(before);
});

it.each(["creation", "upload"])("refuses deletion while an original %s is unresolved", async (kind) => {
  const { client, scope, form } = setup();
  const record = kind === "creation" ? prepareCollaborationCreation(form, crypto.randomUUID())
    : await prepareCollaborationUpload(form, crypto.randomUUID(), new File(["a"], "pending.txt"));
  saveCollaborationDeliveryRecord(record, storage);
  const fetch = vi.fn(); vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, storage)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toContainEqual(record);
});

it.each(["account", "source"])("fences deletion completion after %s changes", async (change) => {
  const { client, scope, form, key } = setup();
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }))));
  const pending = deleteCollaborationDraftAttachment(client, scope, form, fileId, storage);
  await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
  if (change === "account") user.id = source;
  else clearCollaborationSourceAccess(client, scope, source, storage);
  finish(new Response(null, { status: 204 }));
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  if (change === "account") expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, pendingAttachmentDeletions: [{ id: fileId, name: "wrong.pdf" }] }]);
  else {
    expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([]);
    expect(client.getQueryData(key)).toBeUndefined();
  }
});

it("clears private drafts only when file refusal revalidation confirms source access loss", async () => {
  const { client, scope, form, key } = setup();
  const fetch = vi.fn().mockResolvedValueOnce(json({ code: "not_found" }, 404)).mockResolvedValueOnce(json({ code: "forbidden" }, 403));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, storage)).rejects.toMatchObject({ status: 403 });
  expect(fetch.mock.calls[1]![0]).toContain(`/creation-options?source_workspace_id=${source}`);
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([]);
  expect(client.getQueryData(key)).toBeUndefined();
});

it("does not recreate a retired draft when deletion finishes after a new form replaces it", async () => {
  const { client, scope, form } = setup();
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }))));
  const pending = deleteCollaborationDraftAttachment(client, scope, form, fileId, storage);
  await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
  finishCollaborationDeliveryDraft(form.scope, form.draftId, storage);
  const replacement = { ...newCollaborationDeliveryForm(form.scope, "creation"), title: "Next task" };
  saveCollaborationDeliveryRecord(replacement, storage);
  finish(new Response(null, { status: 204 }));
  await pending;
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([replacement]);
});

it("recovers all pending deletions after 503, an empty server list and a new client", async () => {
  const { client, scope, form, key } = setup();
  const fetch = vi.fn().mockResolvedValueOnce(json({ code: "storage_unavailable" }, 503))
    .mockResolvedValueOnce(json({ code: "storage_unavailable" }, 503));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, storage)).rejects.toThrow();
  await expect(deleteCollaborationDraftAttachment(client, scope, form, otherFileId, storage)).rejects.toThrow();
  const restored = readCollaborationDeliveryRecords(form.scope, storage).find((record): record is CollaborationDeliveryForm => record.kind === "form")!;
  expect(restored.pendingAttachmentDeletions).toEqual([{ id: fileId, name: "wrong.pdf" }, { id: otherFileId, name: "keep.pdf" }]);
  expect(() => prepareCollaborationCreation(restored, crypto.randomUUID())).toThrow();
  const reopened = new QueryClient(); clients.push(reopened);
  reopened.setQueryData(key, { draft_id: form.draftId, attachments: [] });
  fetch.mockResolvedValue(new Response(null, { status: 204 }));
  await deleteCollaborationDraftAttachment(reopened, scope, restored, fileId, storage);
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, selectedAttachmentIds: [otherFileId],
    pendingAttachmentDeletions: [{ id: otherFileId, name: "keep.pdf" }] }]);
  await deleteCollaborationDraftAttachment(reopened, scope, restored, otherFileId, storage);
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, selectedAttachmentIds: [] }]);
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual([fileId, otherFileId, fileId, otherFileId]);
});

it("never sends deletion without a saved intent and retains it when saving confirmation fails", async () => {
  const { client, scope, form } = setup();
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  const unavailable = { ...storage, setItem: () => { throw new Error("Storage unavailable"); } };
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, unavailable)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  let writes = 0;
  const failConfirmation = { ...storage, setItem: (key: string, value: string) => {
    if (++writes > 1) throw new Error("Storage unavailable");
    storage.setItem(key, value);
  } };
  await expect(deleteCollaborationDraftAttachment(client, scope, form, fileId, failConfirmation)).rejects.toThrow();
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, pendingAttachmentDeletions: [{ id: fileId, name: "wrong.pdf" }] }]);
  await deleteCollaborationDraftAttachment(client, scope, form, fileId, storage);
  expect(readCollaborationDeliveryRecords(form.scope, storage)).toEqual([{ ...form, selectedAttachmentIds: [otherFileId] }]);
});
