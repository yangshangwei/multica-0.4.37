// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SelectionOperation } from "../selection-actions/types";
import type { Attachment } from "../types";
const h = vi.hoisted(() => ({ current: true, session: "session", server: "server", failWrite: false, data: new Map<string,string>(), cleanup: undefined as undefined | (() => void), abort: vi.fn() }));
vi.mock("../api", () => ({ api: { getSessionScope: () => h.session, getBaseUrl: () => h.server } }));
vi.mock("../platform/storage", () => ({ defaultStorage: { getItem: (key: string) => h.data.get(key) ?? null, setItem: (key: string, value: string) => { if (h.failWrite) throw new Error("Quota exceeded"); h.data.set(key, value); } } }));
vi.mock("../drafts/cleanup-registry", () => ({ registerDraftCleanup: (entry: { resetInMemory: () => void }) => { h.cleanup = entry.resetInMemory; } }));
vi.mock("../drafts/upload-coordinator", () => ({ abortUpload: h.abort }));
vi.mock("../selection-actions", async () => ({ ...await import("../selection-actions/types"), isSelectionScopeCurrent: () => h.current }));
import { discardSelectionChatDraft, getSelectionChatDraftStore } from "./selection-draft";
const op: SelectionOperation = { id: "op", action: "ask", draftKey: "selection:op", scope: { server: "server", viewerId: "viewer", workspaceId: "alpha", generation: 0 }, excerpt: { version: 1, text: "excerpt", label: "source", source: { kind: "issue_description", issueId: "issue" }, visibility: "workspace", capturedAt: "now" }, revision: 0, status: "draft", execution: "none", handoff: "pending", targetId: "target" };
const pending = { clientUploadId: "ours", status: "uploading" as const, filename: "source.png", size: 1 };
const attachment = { id: "attachment", workspace_id: "alpha", filename: "source.png", size_bytes: 1, url: "/api/attachments/attachment/download", content_type: "image/png" } as Attachment;
beforeEach(() => { vi.clearAllMocks(); h.current = true; h.session = "session"; h.server = "server"; h.failWrite = false; h.cleanup?.(); h.data.clear(); });
const draft = () => getSelectionChatDraftStore(op.scope, op.id);
describe("scope-pinned selection question draft", () => {
  it("retains unreadable storage and keeps new edits in memory with a visible error state", () => {
    h.data.set("multica_selection_chat_drafts", "{broken");
    expect(draft().getState().storageError).toBe(true);
    draft().getState().setInputDraft(op.draftKey, "Keep this question");
    expect(draft().getState().inputDrafts[op.draftKey]).toBe("Keep this question");
    expect(h.data.get("multica_selection_chat_drafts")).toBe("{broken");
  });
  it("keeps question and uploaded attachment in memory on quota failure, then persists when storage recovers", () => {
    h.failWrite = true;
    draft().getState().setInputDraft(op.draftKey, "Keep this question");
    draft().getState().addInputDraftUpload(op.draftKey, pending);
    draft().getState().settleInputDraftUpload(op.draftKey, pending.clientUploadId, attachment);
    expect(draft().getState().storageError).toBe(true);
    expect(draft().getState().inputDrafts[op.draftKey]).toBe("Keep this question");
    expect(draft().getState().inputDraftAttachments[op.draftKey]?.[0]?.status).toBe("uploaded");
    h.failWrite = false;
    draft().getState().appendToInputDraft(op.draftKey, "More detail");
    expect(draft().getState().storageError).toBe(false);
    expect(h.data.get("multica_selection_chat_drafts")).toContain("Keep this question");
    expect(h.data.get("multica_selection_chat_drafts")).toContain("attachment");
  });
  it("rejects attachment settlement from another workspace before editor writeback", () => {
    draft().getState().addInputDraftUpload(op.draftKey, pending);
    expect(() => draft().getState().settleInputDraftUpload(op.draftKey, pending.clientUploadId, { ...attachment, workspace_id: "beta" })).toThrow("another workspace");
    expect(draft().getState().inputDraftAttachments[op.draftKey]).toEqual([pending]);
  });
  it("retains an in-flight original slot through workspace rehydration and settles only there", () => {
    const alpha = draft();
    alpha.getState().setInputDraft(op.draftKey, "Alpha question");
    alpha.getState().addInputDraftUpload(op.draftKey, pending);
    const beta = getSelectionChatDraftStore({ ...op.scope, workspaceId: "beta", generation: 1 }, op.id);
    beta.getState().setInputDraft(op.draftKey, "Beta question");
    expect(beta.getState().inputDraftAttachments).toEqual({});
    expect(alpha.getState().inputDraftAttachments[op.draftKey]).toEqual([pending]);
    alpha.getState().settleInputDraftUpload(op.draftKey, "ours", attachment);
    alpha.getState().appendToInputDraft(op.draftKey, "![source](/api/attachments/attachment/download)");
    const resumed = getSelectionChatDraftStore({ ...op.scope, generation: 2 }, op.id);
    expect(resumed).toBe(alpha);
    expect(resumed.getState().inputDraftAttachments[op.draftKey]?.[0]).toMatchObject({ status: "uploaded", attachment: { id: "attachment" } });
    expect(resumed.getState().inputDrafts[op.draftKey]).toContain("Alpha question");
    expect(beta.getState().inputDrafts[op.draftKey]).toBe("Beta question");
    expect(beta.getState().inputDraftAttachments).toEqual({});
  });
  it.each(["session", "server", "logout"] as const)("rejects late settlement after %s changes", (change) => {
    const original = draft(); original.getState().addInputDraftUpload(op.draftKey, pending);
    if (change === "session") h.session = "next-user";
    if (change === "server") h.server = "next-server";
    if (change === "logout") h.cleanup?.();
    const before = [...h.data];
    expect(original.getState().isCurrent()).toBe(false);
    original.getState().settleInputDraftUpload(op.draftKey, "ours", attachment);
    original.getState().appendToInputDraft(op.draftKey, "must not land");
    expect([...h.data]).toEqual(before);
    expect(original.getState().inputDrafts[op.draftKey]).toBeUndefined();
  });
  it("explicit discard only clears the independent question slot", () => {
    draft().getState().addInputDraftUpload(op.draftKey, pending);
    expect(discardSelectionChatDraft(op)).toBe(true);
    expect(h.abort).toHaveBeenCalledExactlyOnceWith("ours");
    expect(draft().getState().inputDraftAttachments).toEqual({});
  });
  it.each(["submitting", "unknown"] as const)("retains %s writes for reconciliation", (status) => {
    draft().getState().addInputDraftUpload(op.draftKey, pending);
    expect(discardSelectionChatDraft({ ...op, status })).toBe(false);
    expect(draft().getState().inputDraftAttachments[op.draftKey]).toEqual([pending]);
  });
  it("cannot clear quote targets or a stale scope", () => {
    expect(discardSelectionChatDraft({ ...op, action: "quote" })).toBe(false);
    h.current = false; expect(discardSelectionChatDraft(op)).toBe(false);
    expect(h.abort).not.toHaveBeenCalled();
  });
});
