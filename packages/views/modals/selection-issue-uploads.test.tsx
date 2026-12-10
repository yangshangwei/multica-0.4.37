// @vitest-environment jsdom
import { useRef, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Attachment } from "@multica/core/types";
import { I18nProvider } from "@multica/core/i18n/react";
import { clearSelectionIssueDraft, getSelectionIssueDraftStore } from "@multica/core/issues/stores/selection-draft-store";
import { abortAll } from "@multica/core/drafts";
import type { ContentEditorRef } from "../editor/content-editor";
import { useIssueCreateUploads } from "./use-issue-create-uploads";
import enCommon from "../locales/en/common.json";
import enEditor from "../locales/en/editor.json";

const mocks = vi.hoisted(() => ({ uploadFile: vi.fn() }));
vi.mock("@multica/core/api", () => ({ api: { uploadFile: mocks.uploadFile, getSessionScope: () => "session" } }));
vi.mock("@multica/core/hooks", () => ({ useOptionalWorkspaceId: () => "workspace" }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const scope = { server: "server", viewerId: "viewer", workspaceId: "workspace", generation: 1 };
const gate = { uploading: false, onUploadingChange: () => {}, isBlocked: () => false };
function Wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider locale="en" resources={{ en: { common: enCommon, editor: enEditor } }}>{children}</I18nProvider>;
}
beforeEach(() => { abortAll(); mocks.uploadFile.mockReset(); localStorage.clear(); });

describe("selection issue upload ownership", () => {
  it("aborts a discarded upload and ignores a successful late response after another draft opens", async () => {
    let resolveUpload!: (attachment: Attachment) => void;
    let signal!: AbortSignal;
    mocks.uploadFile.mockImplementation((_file, _context, capturedSignal) => {
      signal = capturedSignal;
      return new Promise<Attachment>(resolve => { resolveUpload = resolve; });
    });
    const oldDraft = getSelectionIssueDraftStore(scope, "discard-upload");
    const nextDraft = getSelectionIssueDraftStore(scope, "next-upload");
    const view = renderHook(() => useIssueCreateUploads("manual", gate, useRef<ContentEditorRef | null>(null), oldDraft, "selection:discard-upload"), { wrapper: Wrapper });
    await act(async () => { void view.result.current.handleUpload(new File(["selected bytes"], "report.txt", { type: "text/plain" })); });
    expect(oldDraft.getState().draft.shared.attachments).toHaveLength(1);
    view.unmount();
    clearSelectionIssueDraft(scope, "discard-upload");
    nextDraft.getState().setManual({ description: "Next operation content" });
    expect(signal.aborted).toBe(true);
    await act(async () => {
      resolveUpload({ id: "file", workspace_id: "workspace", issue_id: null, comment_id: null, chat_session_id: null, chat_message_id: null,
        uploader_type: "member", uploader_id: "viewer", filename: "report.txt", url: "/files/report.txt", download_url: "",
        markdown_url: "/api/attachments/file/download", content_type: "text/plain", size_bytes: 14, created_at: "now" });
    });
    expect(oldDraft.getState().draft.manual.description).toBe("");
    expect(oldDraft.getState().draft.shared.attachments).toEqual([]);
    expect(nextDraft.getState().draft.manual.description).toBe("Next operation content");
    expect(nextDraft.getState().draft.shared.attachments).toEqual([]);
    expect(localStorage.getItem("multica_selection_issue_drafts")).not.toContain("report.txt");
  });
});
