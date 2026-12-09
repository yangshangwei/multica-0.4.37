// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearSelectionIssueDraft, getSelectionIssueDraftStore } from "./selection-draft-store";
const mocks = vi.hoisted(() => ({ session: "one", records: new Map<string, string>(), abort: vi.fn() }));
vi.mock("../../api", () => ({ api: { getSessionScope: () => mocks.session } }));
vi.mock("../../platform/storage", () => ({ defaultStorage: { getItem: (key: string) => mocks.records.get(key) ?? null, setItem: (key: string, value: string) => { mocks.records.set(key, value); }, removeItem: (key: string) => mocks.records.delete(key) } }));
vi.mock("../../drafts/upload-coordinator", () => ({ abortUpload: mocks.abort, abortAll: vi.fn() }));
const scope = { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 };
beforeEach(() => { mocks.records.clear(); mocks.abort.mockReset(); mocks.session = "one"; });
describe("selection draft discard", () => {
  it("cancels uploads before removing the original draft", () => {
    const draft = getSelectionIssueDraftStore(scope, "discard-test");
    draft.getState().setManual({ description: "Keep ordinary draft elsewhere" });
    draft.getState().setShared({ attachments: [{ clientUploadId: "upload-1", status: "uploading", filename: "file.txt", size: 10 }] });
    mocks.abort.mockImplementation(() => expect(draft.getState().draft.shared.attachments).toHaveLength(1));
    clearSelectionIssueDraft(scope, "discard-test");
    expect(mocks.abort).toHaveBeenCalledWith("upload-1");
    expect(draft.getState().draft.manual.description).toBe("");
    expect(draft.getState().draft.shared.attachments).toEqual([]);
    expect([...mocks.records.values()].join("")).not.toContain("Keep ordinary");
  });
  it("does not let an old API session overwrite a resumed draft", () => {
    const old = getSelectionIssueDraftStore(scope, "identity-test");
    old.getState().setManual({ description: "Saved" });
    mocks.session = "two";
    const fresh = getSelectionIssueDraftStore(scope, "identity-test");
    fresh.getState().setManual({ description: "New session" });
    old.getState().setManual({ description: "Late response" });
    expect(fresh.getState().draft.manual.description).toBe("New session");
    expect([...mocks.records.values()].join("")).not.toContain("Late response");
  });
});
