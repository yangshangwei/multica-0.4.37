// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { StorageAdapter } from "../types/storage";
import { clearCollaborationDrafts, retainCollaborationDraftScope } from "./draft";
import { newCollaborationDeliveryForm, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord } from "./delivery-draft";
import { consumePersonalWorkTransfer, retireAppliedPersonalWorkTransfers, personalWorkPlainText, preparePersonalWorkTransfer, previewPersonalWorkAppend, readPersonalWorkCreations, readPersonalWorkForm, readPersonalWorkRevisions, readPersonalWorkTransfers, savePersonalWorkCreation, savePersonalWorkForm, type PersonalWorkCreationDraft } from "./personal-work-draft";

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const scope = { server: "https://server.example", userId: id(1), issueId: id(2) };
const target = { workspaceId: id(3), issueId: id(4) };
function memory(): StorageAdapter {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => { values.delete(key); }, keys: () => [...values.keys()] };
}
export const creation: PersonalWorkCreationDraft = { kind: "request", scope, createdAt: 1, input: {
  request_id: id(5), target_workspace_id: target.workspaceId, agent_id: id(6), title: "Confirmed", description: "Only chosen text", status: "todo", priority: "none", allow_duplicate: false,
  expected_collaboration_revision: "1", expected_lifecycle_epoch: "1", expected_participant_epoch: "1", expected_account_epoch: "1",
} };

describe("personal work drafts", () => {
  it("preserves pending exact input and per-target unsent forms independently", () => {
    const storage = memory();
    const form = { kind: "form" as const, scope, targetWorkspaceId: target.workspaceId, agentId: id(6), title: "Draft", description: "Original text", status: "backlog", priority: "none" };
    savePersonalWorkForm(form, storage);
    savePersonalWorkForm({ ...form, targetWorkspaceId: id(8), description: "Other workspace" }, storage);
    savePersonalWorkCreation(creation, storage);
    savePersonalWorkCreation({ ...creation, input: { ...creation.input, request_id: id(9) } }, storage);
    expect(readPersonalWorkCreations(scope, storage)).toHaveLength(2);
    expect(() => savePersonalWorkCreation({ ...creation, input: { ...creation.input, title: "Changed" } }, storage)).toThrow();
    expect(readPersonalWorkForm(scope, target.workspaceId, storage)).toEqual(form);
    expect(readPersonalWorkForm(scope, id(8), storage)?.description).toBe("Other workspace");
  });
  it("never merges or submits a delivery until the consumer explicitly applies it", () => {
    const storage = memory();
    const existing = { result: "Earlier result", basis: "Original tests" };
    const transfer = preparePersonalWorkTransfer(scope, { kind: "delivery", target, result: "Selected fix", basis: "https://github.com/acme/repo/pull/4" }, storage);
    expect(previewPersonalWorkAppend(existing, transfer)).toEqual({ result: "Earlier result\n\nSelected fix", basis: "Original tests\n\nhttps://github.com/acme/repo/pull/4", requiresConfirmation: true });
    expect(existing).toEqual({ result: "Earlier result", basis: "Original tests" });
    expect(readPersonalWorkTransfers(scope, storage)).toEqual([transfer]);
    consumePersonalWorkTransfer(transfer, storage);
    expect(readPersonalWorkTransfers(scope, storage)).toEqual([]);
  });
  it("deduplicates revision by decision and target even after append and refresh", () => {
    const storage = memory();
    const input = { kind: "revision" as const, target, decisionId: `${id(7)}:13`, content: "Test 500 MB" };
    const first = preparePersonalWorkTransfer(scope, input, storage);
    expect(preparePersonalWorkTransfer(scope, input, storage).transferId).toBe(first.transferId);
    consumePersonalWorkTransfer(first, storage);
    expect(preparePersonalWorkTransfer(scope, input, storage).applied).toBe(true);
    expect(readPersonalWorkRevisions(scope, target, storage)).toEqual([]);
    preparePersonalWorkTransfer(scope, { ...input, decisionId: `${id(7)}:20` }, storage);
    expect(readPersonalWorkRevisions(scope, target, storage)).toHaveLength(1);
  });
  it("retains a destination application marker if transfer retirement fails", () => {
    const storage = memory();
    const transfer = preparePersonalWorkTransfer(scope, { kind: "delivery", target, result: "Selected fix", basis: "Tests" }, storage);
    const deliveryScope = { server: scope.server, userId: scope.userId, context: { kind: "issue" as const, issueId: scope.issueId, sourceWorkspaceId: target.workspaceId } };
    const form = newCollaborationDeliveryForm(deliveryScope, "result");
    saveCollaborationDeliveryRecord({ ...form, content: "Original\n\nSelected fix", personalWorkTransferIds: [transfer.transferId] }, storage);
    expect(() => consumePersonalWorkTransfer(transfer, { ...storage, removeItem: () => { throw new Error("Storage unavailable"); } })).toThrow();
    const restored = readCollaborationDeliveryRecords(deliveryScope, storage).find((entry) => entry.kind === "form");
    expect(restored).toMatchObject({ content: "Original\n\nSelected fix", personalWorkTransferIds: [transfer.transferId] });
    expect(readPersonalWorkTransfers(scope, storage)).toEqual([transfer]);
    consumePersonalWorkTransfer(transfer, storage);
    expect(readCollaborationDeliveryRecords(deliveryScope, storage)).toEqual([restored]);
  });

  it("blocks sending or clearing a destination until all applied proposals are retired", () => {
    const storage = memory();
    const delivery = preparePersonalWorkTransfer(scope, { kind: "delivery", target, result: "Fix", basis: "Test" }, storage);
    const revision = preparePersonalWorkTransfer(scope, { kind: "revision", target, decisionId: "decision:2", content: "Feedback" }, storage);
    let sent = false;
    let destination = "Original\n\nFeedback";
    const send = (store: StorageAdapter) => {
      retireAppliedPersonalWorkTransfers(scope, [delivery.transferId, revision.transferId], store);
      sent = true;
      destination = "";
    };
    const failed = { ...storage, removeItem: () => { throw new Error("Storage unavailable"); } };
    expect(() => send(failed)).toThrow();
    expect(sent).toBe(false);
    expect(destination).toBe("Original\n\nFeedback");
    expect(readPersonalWorkTransfers(scope, storage)).toHaveLength(1);
    send(storage);
    expect(sent).toBe(true);
    expect(readPersonalWorkTransfers(scope, storage)).toEqual([]);
    expect(readPersonalWorkRevisions(scope, target, storage)).toEqual([]);
    expect(preparePersonalWorkTransfer(scope, { kind: "revision", target, decisionId: "decision:2", content: "Feedback" }, storage).applied).toBe(true);
  });
  it("isolates accounts, endpoints, issues and target workspaces; cleans previews on identity changes", () => {
    const storage = memory();
    preparePersonalWorkTransfer(scope, { kind: "delivery", target, result: "Private", basis: "" }, storage);
    expect(readPersonalWorkTransfers({ ...scope, userId: id(9) }, storage)).toEqual([]);
    expect(readPersonalWorkTransfers({ ...scope, server: "https://other.example" }, storage)).toEqual([]);
    expect(readPersonalWorkTransfers({ ...scope, issueId: id(9) }, storage)).toEqual([]);
    preparePersonalWorkTransfer(scope, { kind: "revision", target, decisionId: "return:2", content: "Private" }, storage);
    expect(readPersonalWorkRevisions(scope, { ...target, workspaceId: id(9) }, storage)).toEqual([]);
    retainCollaborationDraftScope({ ...scope, userId: id(9) }, storage);
    expect(readPersonalWorkTransfers(scope, storage)).toEqual([]);
    savePersonalWorkCreation(creation, storage);
    clearCollaborationDrafts(storage, scope);
    expect(readPersonalWorkCreations(scope, storage)).toEqual([]);
  });
  it("fails closed when exact input cannot be persisted", () => {
    expect(() => savePersonalWorkCreation(creation, { ...memory(), setItem: () => {} })).toThrow();
    expect(() => savePersonalWorkCreation(creation, { ...memory(), keys: undefined })).toThrow();
  });
  it("removes embedded resources and mention authority while retaining selected public links", () => {
    const text = `Fix [@Agent](mention://agent/${id(6)}) ![photo](/api/attachments/${id(7)}/download) !file[log](https://server/api/attachments/${id(8)}/download) [private](https://server/api/collaboration/issues/x/files/y) [PR](https://github.com/acme/repo/pull/4) <img src="secret">`;
    const copied = personalWorkPlainText(text);
    expect(copied).toContain("Agent"); expect(copied).toContain("https://github.com/acme/repo/pull/4");
    expect(copied).not.toMatch(/mention:|\/api\/|<img|!file|!\[/);
  });

  it("does not copy legacy signed upload links with selected comment text", () => {
    const input = "Fix [report](https://cdn.example/uploads/ws/report.pdf?Signature=private-token&Key-Pair-Id=K) " +
      "https://server.example/uploads/ws/test.log?token=private-token " +
      "[relative](/uploads/ws/secret.txt?expires=42) //cdn.example/uploads/ws/file.png " +
      "[PR](https://git.example/org/project/pull/42)";
    const copied = personalWorkPlainText(input);
    expect(copied).toContain("report");
    expect(copied).toContain("https://git.example/org/project/pull/42");
    expect(copied).not.toMatch(/uploads|private-token|expires=42|cdn\.example/);
  });
});
