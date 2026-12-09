import { createRef } from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Attachment } from "@multica/core/types";
import type { SelectionScope } from "@multica/core/selection-actions";
import type { ContentEditorRef } from "../../editor";
import { renderWithI18n } from "../../test/i18n";

const live = vi.hoisted(() => ({
  workspace: "alpha", session: "session", server: "server", upload: vi.fn(),
  editorRef: null as ReturnType<typeof createRef<ContentEditorRef>> | null,
}));
vi.mock("@multica/core/api", async (original) => ({
  ...await original<typeof import("@multica/core/api")>(),
  api: { getSessionScope: () => live.session, getBaseUrl: () => live.server, uploadFile: live.upload },
}));
vi.mock("@multica/core/auth", () => ({
  useAuthStore: Object.assign(() => ({ id: "viewer" }), { getState: () => ({ user: { id: "viewer" } }) }),
}));
vi.mock("@multica/core/paths", async (original) => ({
  ...await original<typeof import("@multica/core/paths")>(), useWorkspaceSlug: () => live.workspace,
}));
vi.mock("../../navigation", () => ({
  useAppOrigin: () => null, resolveClickIntent: () => "push", useOptionalNavigation: () => null,
}));
vi.mock("../../editor/link-hover-card", () => ({ useLinkHover: () => ({}), LinkHoverCard: () => null }));
// Expose only the public handle. The editor, extensions, file input and upload
// coordinator are real; a mocked Tiptap instance misses serialization races.
vi.mock("../../editor", async (original) => {
  const exports = await original<typeof import("../../editor")>();
  const { forwardRef } = await import("react");
  return { ...exports, ContentEditor: forwardRef<ContentEditorRef, React.ComponentProps<typeof exports.ContentEditor>>(
    function ObservableEditor(props, ref) {
      return <exports.ContentEditor {...props} ref={(editor) => {
        if (live.editorRef) live.editorRef.current = editor;
        if (typeof ref === "function") ref(editor);
        else if (ref) ref.current = editor;
      }} />;
    },
  ) };
});
vi.mock("@multica/core/selection-actions", async () => {
  const { createSelectionActionStore } = await import("@multica/core/selection-actions/store");
  const references = await import("@multica/core/selection-actions/reference");
  const data = new Map<string, string>();
  const selection = createSelectionActionStore({
    storage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: key => { data.delete(key); } },
    getIdentity: () => ({ server: live.server, viewerId: "viewer", workspaceId: live.workspace }),
  });
  return { ...references, selectionScopeKey: (scope: SelectionScope) => JSON.stringify([scope.server, scope.viewerId, scope.workspaceId]),
    useSelectionActionStore: selection, isSelectionScopeCurrent: selection.getState().isCurrent };
});

import { createChatStore, registerChatStore, useChatStore } from "@multica/core/chat";
import { setCurrentWorkspace } from "@multica/core/platform";
import { useSelectionActionStore } from "@multica/core/selection-actions";
import { discardSelectionChatDraft, getSelectionChatDraftStore } from "@multica/core/chat/selection-draft";
import { ChatInput } from "./chat-input";

const file: Attachment = {
  id: "attachment", workspace_id: "alpha", issue_id: null, comment_id: null,
  chat_session_id: null, chat_message_id: null, uploader_type: "member", uploader_id: "viewer",
  filename: "private-material.txt", size_bytes: 1, content_type: "text/plain",
  url: "/api/attachments/attachment/download", download_url: "/api/attachments/attachment/download",
  markdown_url: "/api/attachments/attachment/download", created_at: "2026-12-09T00:00:00Z",
};

beforeEach(async () => {
  live.workspace = "alpha"; live.session = "session"; live.server = "server";
  live.editorRef = createRef<ContentEditorRef>();
  live.upload.mockReset();
  localStorage.clear();
  const previous = useSelectionActionStore.getState().operation;
  if (previous) {
    discardSelectionChatDraft(previous);
    useSelectionActionStore.getState().discard(previous.id, previous.scope);
  }
  setCurrentWorkspace("alpha", "alpha");
  registerChatStore(createChatStore({ storage: localStorage }));
  useSelectionActionStore.getState().reset();
  await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
});
afterEach(() => { vi.restoreAllMocks(); });

function mount(draftKey?: string, onSend = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderWithI18n(<QueryClientProvider client={client}>
    <ChatInput onSend={onSend} agentName="Agent" uploadEnabled draftKeyOverride={draftKey} editorKeyOverride={draftKey} />
  </QueryClientProvider>);
}

describe("ordinary chat draft at navigation", () => {
  it("preserves the last edit before debounce when navigating away to select a quote", async () => {
    const view = mount();
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Original unsent text"); });
    expect(useChatStore.getState().inputDrafts.__new__).toBeUndefined();
    view.unmount();
    expect(useChatStore.getState().inputDrafts.__new__).toBe("Original unsent text");
    mount();
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveTextContent("Original unsent text"));
  });

  it.each([null, "existing-session"])("keeps the closing %s draft in Alpha when the workspace mirror has already moved", async (sessionId) => {
    const key = sessionId ?? "__new__";
    useChatStore.getState().setActiveSession(sessionId);
    localStorage.setItem("multica:chat:drafts:beta", JSON.stringify({ [key]: "Unrelated Beta draft" }));
    const view = mount();
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Latest Alpha keystroke"); });
    expect(useChatStore.getState().inputDrafts[key]).toBeUndefined();
    act(() => {
      setCurrentWorkspace("beta", "beta");
      view.unmount();
    });
    await act(async () => { await Promise.resolve(); });
    expect(JSON.parse(localStorage.getItem("multica:chat:drafts:alpha")!)).toEqual({ [key]: "Latest Alpha keystroke" });
    expect(useChatStore.getState().inputDrafts[key]).toBe("Unrelated Beta draft");
    expect(JSON.parse(localStorage.getItem("multica:chat:drafts:beta")!)).toEqual({ [key]: "Unrelated Beta draft" });
  });

  it("does not resurrect a sent draft when acceptance immediately unmounts its composer", async () => {
    const onSend = vi.fn((_body, _attachments, commitInput) => {
      commitInput();
      view.unmount();
      return true;
    });
    const view = mount(undefined, onSend);
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Send this once"); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    expect(useChatStore.getState().inputDrafts.__new__).toBeUndefined();
  });
});

describe("Ask upload recovery with the real editor", () => {
  it("keeps a completed upload when closing flushes the document before placeholder replacement", async () => {
    const selection = useSelectionActionStore.getState();
    const operation = selection.begin("ask", {
      version: 1, text: "selected material", label: "Source", capturedAt: "now", visibility: "private_chat",
      source: { kind: "chat_reply", sessionId: "source", messageId: "message" },
    }, selection.captureScope()!)!;
    const draft = getSelectionChatDraftStore(operation.scope, operation.id);
    let resolveUpload!: (attachment: Attachment) => void;
    live.upload.mockImplementation(() => new Promise<Attachment>(resolve => { resolveUpload = resolve; }));
    const view = mount(operation.draftKey);
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Keep this question"); });
    fireEvent.change(view.container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], file.filename, { type: file.content_type })] },
    });
    await waitFor(() => expect(live.upload).toHaveBeenCalledOnce());
    let closed = false;
    const unsubscribe = draft.subscribe(state => {
      if (!closed && state.inputDraftAttachments[operation.draftKey]?.[0]?.status === "uploaded") {
        closed = true;
        view.unmount();
      }
    });
    try {
      await act(async () => { resolveUpload(file); });
      expect(closed).toBe(true);
      expect(draft.getState().inputDraftAttachments[operation.draftKey]?.[0]?.status).toBe("uploaded");
      expect(draft.getState().inputDrafts[operation.draftKey]).toContain("Keep this question");
      expect(draft.getState().inputDrafts[operation.draftKey]).toContain(file.filename);
    } finally { unsubscribe(); }
  });

  it("omits a deleted file from the restored editor and the outgoing message", async () => {
    const selection = useSelectionActionStore.getState();
    const operation = selection.begin("ask", {
      version: 1, text: "selected material", label: "Source", capturedAt: "now", visibility: "private_chat",
      source: { kind: "chat_reply", sessionId: "source", messageId: "message" },
    }, selection.captureScope()!)!;
    const draft = getSelectionChatDraftStore(operation.scope, operation.id);
    live.upload.mockResolvedValue(file);
    const view = mount(operation.draftKey);
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Keep this question"); });
    fireEvent.change(view.container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], file.filename, { type: file.content_type })] },
    });
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveTextContent(file.filename));
    // Delete the actual uploaded file-card node through the editor's transaction.
    const textbox = screen.getByRole("textbox") as HTMLElement & { editor: import("@tiptap/core").Editor };
    act(() => {
      const editor = textbox.editor;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name !== "fileCard") return;
        editor.commands.deleteRange({ from: position, to: position + node.nodeSize });
        return false;
      });
    });
    expect(screen.getByRole("textbox")).not.toHaveTextContent(file.filename);
    view.unmount();
    const onSend = vi.fn();
    mount(operation.draftKey, onSend);
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    expect(screen.getByRole("textbox")).not.toHaveTextContent(file.filename);
    expect(draft.getState().inputDrafts[operation.draftKey]).not.toContain(file.filename);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    expect(onSend).toHaveBeenCalledWith("Keep this question", undefined, expect.any(Function), []);
  });

  it("restores a file delivered after closing Ask and switching workspace", async () => {
    const selection = useSelectionActionStore.getState();
    const operation = selection.begin("ask", {
      version: 1, text: "selected material", label: "Source", capturedAt: "now", visibility: "private_chat",
      source: { kind: "chat_reply", sessionId: "source", messageId: "message" },
    }, selection.captureScope()!)!;
    const draft = getSelectionChatDraftStore(operation.scope, operation.id);
    let resolveUpload!: (attachment: Attachment) => void;
    live.upload.mockImplementation(() => new Promise<Attachment>(resolve => { resolveUpload = resolve; }));
    const view = mount(operation.draftKey);
    await waitFor(() => expect(live.editorRef?.current?.isReady()).toBe(true));
    act(() => { live.editorRef?.current?.insertMarkdownAtEnd("Keep this question"); });
    fireEvent.change(view.container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], file.filename, { type: file.content_type })] },
    });
    await waitFor(() => expect(live.upload).toHaveBeenCalledOnce());
    expect(draft.getState().inputDraftAttachments[operation.draftKey]?.[0]?.status).toBe("uploading");
    view.unmount();
    live.workspace = "beta";
    await act(async () => {
      useSelectionActionStore.getState().reset();
      await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
      resolveUpload(file);
    });
    expect(draft.getState().inputDrafts[operation.draftKey]).toContain("Keep this question");
    expect(draft.getState().inputDrafts[operation.draftKey]).toContain(file.filename);
    expect(draft.getState().inputDraftAttachments[operation.draftKey]?.[0]?.status).toBe("uploaded");
    live.workspace = "alpha";
    await act(async () => {
      useSelectionActionStore.getState().reset();
      await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
    });
    mount(operation.draftKey);
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveTextContent(file.filename));
    expect(screen.getByRole("textbox")).toHaveTextContent("Keep this question");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });
});
