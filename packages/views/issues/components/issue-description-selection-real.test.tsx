import { createRef, type ReactNode } from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentEditorRef } from "../../editor";
import { renderWithI18n } from "../../test/i18n";

const live = vi.hoisted(() => ({ checked: false, save: vi.fn() }));
vi.mock("@multica/core/api", async (original) => {
  const exports = await original<typeof import("@multica/core/api")>();
  return { ...exports, api: { ...exports.api, getBaseUrl: () => "server" } };
});
vi.mock("@multica/core/auth", () => ({ useAuthStore: Object.assign(() => ({ id: "viewer" }), { getState: () => ({ user: { id: "viewer" } }) }) }));
vi.mock("@multica/core/paths", async (original) => ({
  ...await original<typeof import("@multica/core/paths")>(), useWorkspaceSlug: () => null,
}));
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
vi.mock("../../navigation", () => ({ useAppOrigin: () => null, resolveClickIntent: () => "push" }));
vi.mock("../../editor/link-hover-card", () => ({ useLinkHover: () => ({}), LinkHoverCard: () => null }));

import { IssueDescriptionEditor } from "./issue-description-editor";

beforeEach(() => { live.checked = false; live.save.mockClear(); });
function mount(description: string) {
  const editorRef = createRef<ContentEditorRef>();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const content = (value: string) => <QueryClientProvider client={client}>
    <IssueDescriptionEditor issueId="issue" userId="viewer" server="server" draftKey="draft" description={value} editorRef={editorRef} pendingAttachments={{ current: [] }} />
  </QueryClientProvider>;
  const result = renderWithI18n(content(description));
  return { editorRef, rerender: (value: string) => result.rerender(content(value)) };
}
function canCapture() {
  fireEvent.click(screen.getByRole("button", { name: "Check source" }));
  return live.checked;
}

describe("saved description eligibility with the real editor", () => {
  it("accepts unchanged saved Markdown after Tiptap canonicalizes emphasis", async () => {
    const { editorRef } = mount("_saved italic_");
    await waitFor(() => expect(editorRef.current?.isReady()).toBe(true));
    expect(editorRef.current?.getMarkdown().trim()).toBe("*saved italic*");
    expect(editorRef.current?.getDocumentBaseMarkdown()).toBe("_saved italic_");
    expect(canCapture()).toBe(true);
    expect(live.save).not.toHaveBeenCalled();
    act(() => { editorRef.current?.insertMarkdownAtEnd("Immediate unsaved edit"); });
    expect(editorRef.current?.isContentDirty()).toBe(true);
    expect(canCapture()).toBe(false);
    expect(live.save).not.toHaveBeenCalled();
  });

  it("keeps a skipped server update ineligible even after the local debounce is flushed", async () => {
    const { editorRef, rerender } = mount("_saved italic_");
    await waitFor(() => expect(editorRef.current?.isReady()).toBe(true));
    act(() => { editorRef.current?.insertMarkdownAtEnd("Keep local edit"); });
    rerender("A newer server description");
    expect(editorRef.current?.getDocumentBaseMarkdown()).toBe("_saved italic_");
    expect(canCapture()).toBe(false);
    act(() => { editorRef.current?.flushPendingUpdate(); });
    expect(editorRef.current?.isContentDirty()).toBe(false);
    expect(canCapture()).toBe(false);
    act(() => { editorRef.current?.adoptContent("A newer server description"); });
    expect(editorRef.current?.getDocumentBaseMarkdown()).toBe("A newer server description");
    expect(canCapture()).toBe(true);
  });
});
