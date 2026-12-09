import { createRef, useImperativeHandle, type ReactNode, type Ref } from "react";
import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentEditorRef } from "../../editor";
import { renderWithI18n } from "../../test/i18n";
import { IssueDescriptionEditor } from "./issue-description-editor";

const live = vi.hoisted(() => ({ text: "Saved description", pending: false, uploading: false, ready: true, checked: false, save: vi.fn() }));
vi.mock("@multica/core/api", () => ({ api: { getBaseUrl: () => "server" }, errorCode: () => "" }));
vi.mock("@multica/core/auth", () => ({ useAuthStore: Object.assign(() => ({ id: "viewer" }), { getState: () => ({ user: { id: "viewer" } }) }) }));
vi.mock("@multica/core/issues/mutations", () => ({ useUpdateIssue: () => ({ mutateAsync: live.save }) }));
vi.mock("@multica/core/issues/stores/description-draft-store", () => ({
  useIssueDescriptionDraft: () => null, getIssueDescriptionDraft: () => null,
  setIssueDescriptionDraft: vi.fn(), saveIssueDescriptionDraft: vi.fn(),
  descriptionDraftSession: () => 1, isIssueDescriptionDraftVolatile: () => false,
}));
vi.mock("../../selection-actions", () => ({
  IssueDescriptionSelectionSource: ({ canCapture, children }: { canCapture: () => boolean; children: (actions: ReactNode) => ReactNode }) => <>
    <button onClick={() => { live.checked = canCapture(); }}>Check source</button>{children(null)}
  </>,
}));
vi.mock("../../editor", () => ({
  ContentEditor: ({ ref }: { ref: Ref<unknown> }) => {
    useImperativeHandle(ref, () => ({ isReady: () => live.ready, isContentDirty: () => live.pending, hasActiveUploads: () => live.uploading, getDocumentBaseMarkdown: () => live.text }));
    return <div>Editor fixture</div>;
  },
}));

beforeEach(() => { live.text = "Saved description"; live.pending = false; live.uploading = false; live.ready = true; live.save.mockClear(); });
function mount() {
  renderWithI18n(<IssueDescriptionEditor issueId="issue" userId="viewer" server="server" draftKey="draft" description="Saved description" editorRef={createRef<ContentEditorRef>()} pendingAttachments={{ current: [] }} />);
}
function canCapture() { fireEvent.click(screen.getByRole("button", { name: "Check source" })); return live.checked; }

// ContentEditor owns the real debounce contract. This host proves its live ref
// is consulted before any outgoing update or durable draft has been emitted.
describe("saved description selection eligibility", () => {
  it("blocks immediate pending edits and a document loaded from another baseline", () => {
    mount(); expect(canCapture()).toBe(true);
    live.pending = true; expect(canCapture()).toBe(false);
    live.pending = false; live.text = "A newer unsaved description"; expect(canCapture()).toBe(false);
    expect(live.save).not.toHaveBeenCalled();
    live.text = "Saved description"; expect(canCapture()).toBe(true);
  });
  it("blocks an unready editor or an active upload even when saved text matches", () => {
    mount(); live.ready = false; expect(canCapture()).toBe(false);
    live.ready = true; live.uploading = true; expect(canCapture()).toBe(false);
    live.uploading = false; expect(canCapture()).toBe(true);
  });
});
