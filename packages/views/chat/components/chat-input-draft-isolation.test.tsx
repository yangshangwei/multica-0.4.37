vi.mock("@multica/core/hooks", () => ({ useOptionalWorkspaceId: () => undefined }));
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@multica/core/i18n/react";
import type { SelectionScope } from "@multica/core/selection-actions";
import type { UploadResult } from "@multica/core/hooks/use-file-upload";
import enCommon from "../../locales/en/common.json";
import enChat from "../../locales/en/chat.json";
import enEditor from "../../locales/en/editor.json";
import enSelection from "../../locales/en/selection-actions.json";

// Uploads flow through the module-level coordinator, which calls
// `api.uploadFile(file, ctx, signal)` (MUL-5181 L2).
const mockApiUploadFile = vi.hoisted(() => vi.fn());
const access = vi.hoisted(() => ({ source: true, target: true, failure: false, pending: null as Promise<boolean> | null, fetchQuery: vi.fn(), workspace: "workspace", server: "server", session: "session" }));
const queryClient = vi.hoisted(() => ({ fetchQuery: access.fetchQuery }));

vi.mock("@multica/core/api", () => ({
  api: { uploadFile: mockApiUploadFile, getSessionScope: () => access.session, getBaseUrl: () => access.server },
}));

/**
 * Draft isolation across a composer switch, driven through the REAL
 * ContentEditor — its real 100ms `onUpdate` debounce, its real dirty guard,
 * and its real `onUpdateRef`-resolves-to-latest-render behavior.
 *
 * chat-input.test.tsx mocks ContentEditor with an instant `onUpdate`, which
 * cannot see this class of bug at all: the hazard only exists in the window
 * between a keystroke and its debounce firing. So only Tiptap's primitive is
 * mocked here (as in editor/content-editor.test.tsx); everything from
 * ContentEditor upward is the real component.
 *
 * The bug being pinned (MUL-4864 review): one editor instance serves every
 * chat draft. Typing in session A arms a debounce; switching to session B
 * before it fires means the timer runs with B's `draftKey` in scope, filing
 * A's document into B's draft — breaking "existing sessions keep independent
 * drafts" and risking A's context being sent to B's agent.
 */

const editorState = vi.hoisted(() => ({
  isFocused: false,
  isDestroyed: false,
  markdown: "",
  uploadingNodes: [] as Array<{ attrs: { uploading?: boolean } }>,
}));
const editorInstance = vi.hoisted<{ current: unknown }>(() => ({ current: null }));
const onCreateFired = vi.hoisted(() => ({ value: false }));
const transactionListeners = vi.hoisted(() => ({ current: [] as Array<() => void> }));
const latestEditorOptions = vi.hoisted<{
  current?: { onUpdate?: (args: { editor: unknown }) => void };
}>(() => ({}));
const mockSetContent = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => queryClient,
}));
vi.mock("@multica/core/chat/selection-queries", () => ({
  selectionChatSessionOptions: (_scope: unknown, id: string) => ({ queryKey: ["target", id] }),
}));
// Captures what ContentEditor wires into its extensions. `onSubmitRef` is the
// Mod+Enter path — it bypasses the SubmitButton entirely, which is why the
// send guards live inside the handler and not only in the button's disabled
// state.
const capturedExtOptions = vi.hoisted<{
  current?: { onSubmitRef?: { current?: () => void } };
}>(() => ({}));
vi.mock("../../editor/extensions", () => ({
  createEditorExtensions: (options: { onSubmitRef?: { current?: () => void } }) => {
    capturedExtOptions.current = options;
    return [];
  },
}));
// Mirrors the real contract that matters here: `handler` is captured at CALL
// time (content-editor passes `onUploadFileRef.current` when the upload
// starts), and on completion the real implementation dispatches into the SAME
// editor instance — which is what fires onUpdate. Tests drive that dispatch
// explicitly via `finishUpload()`.
vi.mock("../../editor/extensions/file-upload", async () => ({
  // Only the insert flow is stubbed; the paste-as-file tagging helpers are
  // plain module state the upload hook reads on every settle.
  ...(await vi.importActual<typeof import("../../editor/extensions/file-upload")>(
    "../../editor/extensions/file-upload",
  )),
  uploadAndInsertFile: async (
    _editor: unknown,
    file: File,
    handler: (f: File, uploadId: string) => Promise<unknown>,
  ) => {
    await handler(file, crypto.randomUUID());
  },
}));
vi.mock("../../editor/utils/preprocess", () => ({
  preprocessMarkdown: (value: string) => value,
}));
vi.mock("../../editor/utils/repair-list-items", () => ({
  repairEmptyListItems: vi.fn(() => false),
}));
vi.mock("../../editor/bubble-menu", () => ({
  EditorBubbleMenu: () => null,
}));
vi.mock("../../editor/attachment-download-context", () => ({
  AttachmentDownloadProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@tiptap/react", () => ({
  useEditor: (options: {
    onCreate?: (args: { editor: unknown }) => void;
    onUpdate?: (args: { editor: unknown }) => void;
  }) => {
    latestEditorOptions.current = options;
    if (!editorInstance.current) {
      editorInstance.current = {
        isInitialized: true,
        get isFocused() {
          return editorState.isFocused;
        },
        get isDestroyed() {
          return editorState.isDestroyed;
        },
        commands: {
          focus: vi.fn(),
          blur: vi.fn(),
          clearContent: vi.fn(() => {
            editorState.markdown = "";
          }),
          setContent: mockSetContent,
          insertContentAt: (_position: number, markdown: string) => {
            editorState.markdown += `\n\n${markdown}`;
            latestEditorOptions.current?.onUpdate?.({ editor: editorInstance.current });
          },
          setTextSelection: vi.fn(),
        },
        getMarkdown: () => editorState.markdown,
        on: (event: string, cb: () => void) => {
          if (event === "transaction") transactionListeners.current.push(cb);
        },
        off: (event: string, cb: () => void) => {
          if (event !== "transaction") return;
          transactionListeners.current = transactionListeners.current.filter((l) => l !== cb);
        },
        view: { dispatch: vi.fn() },
        state: {
          get tr() {
            return { __emptyTransaction: true };
          },
          doc: {
            content: { size: 0 },
            descendants: (cb: (node: { attrs: { uploading?: boolean } }) => boolean | void) => {
              for (const node of editorState.uploadingNodes) {
                if (cb(node) === false) break;
              }
            },
          },
          selection: { empty: true, from: 0, to: 0 },
        },
      };
    }
    if (!onCreateFired.value) {
      onCreateFired.value = true;
      options?.onCreate?.({ editor: editorInstance.current });
    }
    return editorInstance.current;
  },
  EditorContent: ({ className }: { className?: string }) => (
    <div className={className} data-testid="editor-content" />
  ),
}));

vi.mock("@multica/core/chat", () => {
  const state = {
    activeSessionId: null as string | null,
    selectedAgentId: "agent-1",
    inputDrafts: {} as Record<string, string>,
    inputDraftAttachments: {} as Record<string, unknown[]>,
    setInputDraft: vi.fn((key: string, value: string) => {
      state.inputDrafts[key] = value;
    }),
    setInputDraftAttachments: vi.fn(),
    addInputDraftAttachment: vi.fn(),
    appendToInputDraft: vi.fn(),
    addInputDraftUpload: vi.fn((key: string, upload: { clientUploadId: string }) => {
      const existing = state.inputDraftAttachments[key] ?? [];
      state.inputDraftAttachments[key] = [...existing, upload];
    }),
    settleInputDraftUpload: vi.fn(),
    failInputDraftUpload: vi.fn(),
    removeInputDraftUpload: vi.fn(),
    captureInputDraftWriter: () => (key: string, value: string) => state.setInputDraft(key, value),
    clearInputDraft: vi.fn(),
  };
  return {
    DRAFT_NEW_SESSION: "__new__",
    useChatStore: Object.assign(
      (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
      { getState: () => state },
    ),
  };
});

vi.mock("@multica/core/selection-actions", async () => {
  const { createSelectionActionStore } = await import("@multica/core/selection-actions/store");
  const references = await import("@multica/core/selection-actions/reference");
  const data = new Map<string, string>();
  const selection = createSelectionActionStore({
    storage: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: (key) => { data.delete(key); } },
    getIdentity: () => ({ server: access.server, viewerId: "user", workspaceId: access.workspace }),
  });
  return { ...references, selectionScopeKey: (scope: SelectionScope) => JSON.stringify([scope.server, scope.viewerId, scope.workspaceId]), useSelectionActionStore: selection, isSelectionScopeCurrent: selection.getState().isCurrent,
    selectionSourceAccessOptions: () => ({ queryKey: ["source"] }) };
});

import { ChatInput } from "./chat-input";
import { useSelectionActionStore, serializeSelectionReference, hasSelectionReference } from "@multica/core/selection-actions";
import { useChatStore } from "@multica/core/chat";
import { discardSelectionChatDraft, getSelectionChatDraftStore } from "@multica/core/chat/selection-draft";

const TEST_RESOURCES = { en: { common: enCommon, chat: enChat, editor: enEditor, "selection-actions": enSelection } };

function makeUpload(id: string, filename: string): UploadResult {
  const link = `/api/attachments/${id}/download`;
  return {
    id,
    filename,
    workspace_id: "ws-1",
    issue_id: null,
    comment_id: null,
    chat_session_id: null,
    chat_message_id: null,
    uploader_type: "member",
    uploader_id: "user-1",
    url: link,
    download_url: link,
    markdown_url: link,
    content_type: "image/png",
    size_bytes: 1,
    created_at: new Date(0).toISOString(),
    markdownLink: link,
    link,
  };
}

function store() {
  return useChatStore.getState() as unknown as {
    activeSessionId: string | null;
    selectedAgentId: string;
    inputDrafts: Record<string, string>;
    inputDraftAttachments: Record<string, unknown[]>;
  };
}

function element(props: Partial<React.ComponentProps<typeof ChatInput>> = {}) {
  return (
    <I18nProvider locale="en" resources={TEST_RESOURCES}>
      <ChatInput onSend={vi.fn()} agentName="Multica" {...props} />
    </I18nProvider>
  );
}

/** ContentEditor publishes upload-queue flips off `editor.on("transaction")`,
 *  not off onUpdate — every insert/dispatch below is a transaction in the real
 *  editor, so the tests emit one too. */
function emitTransaction() {
  act(() => {
    for (const listener of [...transactionListeners.current]) listener();
  });
}

/** Put the editor in the state a live upload leaves it in: file-upload.ts
 *  inserts a blob placeholder node (attrs.uploading = true) via a transaction,
 *  so `hasUploadingNode` — and therefore Guard 0, `hasActiveUploads`, and the
 *  host's upload gate — all report an upload in flight. */
function beginUpload(markdown: string) {
  editorState.uploadingNodes = [{ attrs: { uploading: true } }];
  type(markdown);
  emitTransaction();
}

/** What file-upload.ts does on completion: swap the blob for the CDN URL and
 *  clear the uploading flag, then dispatch into the SAME editor instance. That
 *  dispatch both fires onUpdate and, as a transaction, is how ContentEditor
 *  publishes the flip that un-gates the host. */
function finishUpload(markdown: string) {
  editorState.uploadingNodes = [];
  type(markdown);
  emitTransaction();
}

/** Simulate real typing: move the document, then fire the editor's own
 *  (debounced) onUpdate exactly as Tiptap would. */
function type(markdown: string) {
  editorState.markdown = markdown;
  act(() => {
    latestEditorOptions.current?.onUpdate?.({ editor: editorInstance.current });
  });
}

describe("ChatInput draft isolation across a composer switch (real debounce)", () => {
  beforeEach(async () => {
    access.workspace = "workspace"; access.session = "session"; access.server = "server";
    const old = useSelectionActionStore.getState().operation;
    if (old) useSelectionActionStore.getState().discard(old.id, old.scope);
    useSelectionActionStore.getState().reset();
    await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
    access.source = true; access.target = true; access.failure = false; access.pending = null;
    access.fetchQuery.mockReset().mockImplementation(async ({ queryKey }: { queryKey: string[] }) => {
      if (access.failure) throw new Error("Access unavailable");
      if (queryKey[0] === "source") return access.pending ?? access.source;
      return access.target ? { id: queryKey[1], workspace_id: "workspace", creator_id: "user", status: "active", channel_source: null } : null;
    });
    vi.useFakeTimers();
    editorState.isFocused = true;
    editorState.isDestroyed = false;
    editorState.markdown = "";
    editorState.uploadingNodes = [];
    editorInstance.current = null;
    onCreateFired.value = false;
    latestEditorOptions.current = undefined;
    mockSetContent.mockReset();
    const s = store();
    s.activeSessionId = null;
    s.selectedAgentId = "agent-1";
    s.inputDrafts = {};
    s.inputDraftAttachments = {};
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });


  function quote(targetId: string) {
    const selection = useSelectionActionStore.getState();
    const scope = selection.captureScope()!;
    const op = selection.begin("quote", { version: 1, text: "selected material", label: "source", source: { kind: "issue_description", issueId: "issue" }, capturedAt: "now", visibility: "workspace" }, scope)!;
    selection.update(op.id, scope, { targetId });
    return useSelectionActionStore.getState().operation!;
  }

  it("appends a quote to immediate live edits and preserves the target's attachments", async () => {
    store().activeSessionId = "target";
    const attachment = makeUpload("existing", "existing.png");
    const uploads = [{ clientUploadId: "upload", status: "uploaded", attachment }];
    store().inputDraftAttachments.target = uploads;
    const { rerender } = render(element());
    type(`just typed ![existing](${attachment.url})`);
    expect(store().inputDrafts.target).toBeUndefined();
    let op!: ReturnType<typeof quote>;
    act(() => { op = quote("target"); });
    rerender(element());
    await act(async () => {});
    expect(store().inputDrafts.target).toContain("just typed");
    expect(hasSelectionReference(store().inputDrafts.target!, op.id)).toBe(true);
    expect(store().inputDraftAttachments.target).toEqual(uploads);
    expect(useSelectionActionStore.getState().operation).toBeNull();
    expect(useSelectionActionStore.getState().operations).toEqual([]);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(store().inputDrafts.target!.match(/<!-- multica-reference:v1:/g)).toHaveLength(1);
  });

  it("defers quote delivery while an upload holds the previous draft, then appends to the loaded target", async () => {
    mockSetContent.mockImplementation((value: string) => { editorState.markdown = value; });
    store().activeSessionId = "session-a";
    store().inputDrafts["session-b"] = "B's own words";
    const { rerender } = render(element());
    beginUpload("A upload content");
    act(() => { quote("session-b"); });
    store().activeSessionId = "session-b";
    rerender(element());
    expect(store().inputDrafts["session-b"]).toBe("B's own words");
    expect(useSelectionActionStore.getState().operation?.handoff).toBe("pending");
    expect(access.fetchQuery).not.toHaveBeenCalled();
    finishUpload("A settled content");
    rerender(element());
    await act(async () => {});
    expect(store().inputDrafts["session-a"]).toBe("A settled content");
    expect(store().inputDrafts["session-b"]).toContain("B's own words");
    expect(store().inputDrafts["session-b"]).toContain("selected material");
    expect(store().inputDrafts["session-b"]).not.toContain("A settled content");
    expect(useSelectionActionStore.getState().operation).toBeNull();
    expect(useSelectionActionStore.getState().operations).toEqual([]);
  });

  it("does not duplicate an already persisted quote after a recovered pending handoff", async () => {
    store().activeSessionId = "target";
    const op = quote("target");
    const existing = serializeSelectionReference({ ...op.excerpt, id: op.id });
    editorState.markdown = existing;
    store().inputDrafts.target = existing;
    render(element());
    await act(async () => {});
    expect(access.fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ["source"] }));
    expect(access.fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ["target", "target"] }));
    expect(store().inputDrafts.target!.match(/<!-- multica-reference:v1:/g)).toHaveLength(1);
    expect(useSelectionActionStore.getState().operation).toBeNull();
    expect(useSelectionActionStore.getState().operations).toEqual([]);
  });

  it.each(["source", "target", "failure"] as const)("keeps a recovered quote pending when %s access is not confirmed", async (reason) => {
    store().activeSessionId = "target"; store().inputDrafts.target = "Keep target draft";
    editorState.markdown = "Keep target draft";
    if (reason === "failure") access.failure = true; else access[reason] = false;
    quote("target"); render(element());
    await act(async () => {});
    expect(store().inputDrafts.target).toBe("Keep target draft");
    expect(useSelectionActionStore.getState().operation?.handoff).toBe("pending");
  });

  it("does not consume a quote after its target changes during access validation", async () => {
    let release!: (allowed: boolean) => void;
    access.pending = new Promise<boolean>(resolve => { release = resolve; });
    store().activeSessionId = "target";
    const op = quote("target"); render(element());
    act(() => { useSelectionActionStore.getState().update(op.id, op.scope, { targetId: "another" }); });
    await act(async () => { release(true); });
    expect(store().inputDrafts.target).toBeUndefined();
    expect(useSelectionActionStore.getState().operation?.handoff).toBe("pending");
  });

  it("revalidates a quote deferred behind an upload after source access is revoked", async () => {
    store().activeSessionId = "target";
    const { rerender } = render(element());
    beginUpload("Target draft being uploaded");
    act(() => { quote("target"); });
    expect(access.fetchQuery).not.toHaveBeenCalled();
    access.source = false;
    finishUpload("Target draft with finished upload");
    rerender(element());
    await act(async () => {});
    act(() => { vi.advanceTimersByTime(1000); });
    expect(store().inputDrafts.target).toBe("Target draft with finished upload");
    expect(useSelectionActionStore.getState().operation?.handoff).toBe("pending");
    expect(access.fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ["source"] }));
  });

  function ask() {
    const selection = useSelectionActionStore.getState();
    return selection.begin("ask", { version: 1, text: "selected", label: "source", source: { kind: "issue_description", issueId: "issue" }, capturedAt: "now", visibility: "workspace" }, selection.captureScope()!)!;
  }

  it("keeps an Ask upload in its original draft after workspace switch unmounts the composer", async () => {
    const op = ask();
    const original = getSelectionChatDraftStore(op.scope, op.id);
    let settle!: (value: UploadResult) => void;
    mockApiUploadFile.mockImplementation(() => new Promise<UploadResult>(resolve => { settle = resolve; }));
    const mounted = render(element({ uploadEnabled: true, draftKeyOverride: op.draftKey, editorKeyOverride: op.draftKey }));
    type("Original question");
    await act(async () => {
      fireEvent.drop(screen.getByTestId("editor-content"), {
        dataTransfer: { files: [new File(["x"], "source.png", { type: "image/png" })] },
      });
    });
    expect(original.getState().inputDraftAttachments[op.draftKey]?.[0]?.status).toBe("uploading");
    mounted.unmount();
    access.workspace = "other-workspace";
    await act(async () => {
      useSelectionActionStore.getState().reset();
      await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
    });
    // Workspace rehydration replaces ordinary chat maps while the original
    // coordinator request remains alive outside its mounted composer.
    store().inputDrafts = { __new__: "Other workspace question" };
    store().inputDraftAttachments = { __new__: [{ clientUploadId: "other", status: "failed" }] };
    await act(async () => { settle({ ...makeUpload("source", "source.png"), workspace_id: "workspace" }); });
    expect(original.getState().inputDrafts[op.draftKey]).toContain("Original question");
    expect(original.getState().inputDrafts[op.draftKey]).toContain("/api/attachments/source/download");
    expect(original.getState().inputDraftAttachments[op.draftKey]?.[0]).toMatchObject({ status: "uploaded", attachment: { id: "source" } });
    expect(store().inputDrafts).toEqual({ __new__: "Other workspace question" });
    expect(store().inputDraftAttachments).toEqual({ __new__: [{ clientUploadId: "other", status: "failed" }] });
    access.workspace = "workspace";
    await act(async () => {
      useSelectionActionStore.getState().reset();
      await useSelectionActionStore.getState().hydrate(useSelectionActionStore.getState().captureScope()!);
    });
    const restored = useSelectionActionStore.getState().operation!;
    expect(restored.id).toBe(op.id);
    expect(getSelectionChatDraftStore(restored.scope, restored.id)).toBe(original);
    editorInstance.current = null; onCreateFired.value = false;
    render(element({ uploadEnabled: true, draftKeyOverride: restored.draftKey, editorKeyOverride: restored.draftKey }));
    expect(original.getState().inputDraftAttachments[restored.draftKey]?.[0]?.status).toBe("uploaded");
    expect(store().inputDrafts.__new__).toBe("Other workspace question");
  });

  it("shows local persistence failure while retaining the typed question", () => {
    const op = ask();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    render(element({ draftKeyOverride: op.draftKey, editorKeyOverride: op.draftKey }));
    type("Keep the live question");
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole("status").textContent).toBe(enSelection.host.storage_error);
    expect(getSelectionChatDraftStore(op.scope, op.id).getState().inputDrafts[op.draftKey]).toBe("Keep the live question");
  });

  it("does not resurrect a discarded Ask draft when its editor unmounts before debounce", () => {
    const op = ask();
    const mounted = render(element({ draftKeyOverride: op.draftKey, editorKeyOverride: op.draftKey }));
    type("Explicitly discarded question");
    act(() => { expect(discardSelectionChatDraft(op)).toBe(true); });
    mounted.unmount();
    expect(getSelectionChatDraftStore(op.scope, op.id).getState().inputDrafts[op.draftKey]).toBeUndefined();
  });

  it("keeps the ordinary new-chat draft and attachments separate from the question draft", () => {
    store().inputDrafts.__new__ = "ordinary new chat";
    const attachments = [{ clientUploadId: "ordinary", status: "failed", error: "offline" }];
    store().inputDraftAttachments.__new__ = attachments;
    const selection = useSelectionActionStore.getState();
    const scope = selection.captureScope()!;
    const op = selection.begin("ask", { version: 1, text: "selected", label: "source", source: { kind: "issue_description", issueId: "issue" }, capturedAt: "now", visibility: "workspace" }, scope)!;
    render(element({ draftKeyOverride: op.draftKey, editorKeyOverride: op.draftKey }));
    type("my question");
    act(() => { vi.advanceTimersByTime(1000); });
    expect(store().inputDrafts.__new__).toBe("ordinary new chat");
    expect(store().inputDraftAttachments.__new__).toEqual(attachments);
    expect(store().inputDrafts[op.draftKey]).toBeUndefined();
    expect(getSelectionChatDraftStore(scope, op.id).getState().inputDrafts[op.draftKey]).toBe("my question");
  });

  it("files unflushed keystrokes under the session they were typed in, never the one switched to", () => {
    store().activeSessionId = "session-a";
    const { rerender } = render(element());

    // Typed in A. The debounce is armed but has NOT fired — this is the whole
    // hazard window.
    type("secret plan for agent A");
    expect(store().inputDrafts).toEqual({});

    // User clicks session B inside that window.
    store().activeSessionId = "session-b";
    rerender(element());

    // A's words belong to A.
    expect(store().inputDrafts["session-a"]).toBe("secret plan for agent A");
    // …and must never have reached B.
    expect(store().inputDrafts["session-b"]).toBeUndefined();

    // The armed timer must not resurrect the cross-write after the fact.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(store().inputDrafts["session-b"]).toBeUndefined();
    expect(store().inputDrafts["session-a"]).toBe("secret plan for agent A");
  });

  it("loads the incoming session's own draft instead of leaving the old document on screen", () => {
    store().activeSessionId = "session-a";
    store().inputDrafts["session-b"] = "B's own words";
    const { rerender } = render(element());

    type("A's unflushed words");
    store().activeSessionId = "session-b";
    rerender(element());

    // The dirty guard would have suppressed this sync; flushing clears the
    // dirt, so B's draft actually loads.
    expect(mockSetContent).toHaveBeenCalled();
  });

  it("keeps a New Chat draft intact when only the agent changes", () => {
    // The MUL-4864 headline behavior, verified through the real debounce:
    // switching agent does not move draftKey, so there is nothing to flush and
    // nothing to lose.
    const { rerender } = render(element());
    type("half a thought");

    store().selectedAgentId = "agent-2";
    rerender(element());

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    // One slot, holding the text, still the New Chat slot.
    expect(store().inputDrafts).toEqual({ __new__: "half a thought" });
  });

  // An in-flight upload PINS the editor to the source document: Guard 0 in
  // ContentEditor refuses to setContent over an `uploading` node (doing so
  // strands the upload's finalize and the file vanishes). So while the upload
  // runs, the instance still holds A's document even though the user is on B —
  // and the upload's own completion dispatch fires onUpdate on that instance.
  // Every write it produces belongs to A, not to wherever the user navigated.
  //
  // `useUploadGate` does NOT protect this: it gates submit, not session/agent
  // navigation (use-chat-controller.ts handleSelectSession has no upload check).
  describe("with an upload in flight", () => {
    it("keeps the completing upload's markdown in the source draft, never the one switched to", () => {
      store().activeSessionId = "session-a";
      store().inputDrafts["session-b"] = "B's own words";
      const { rerender } = render(element());

      beginUpload("look at this ![](blob:local-preview)");

      // User clicks session B while the upload is still running.
      store().activeSessionId = "session-b";
      rerender(element());

      // Upload lands: blob → CDN URL, uploading flag cleared, dispatched into
      // the same instance.
      finishUpload("look at this ![](/api/attachments/att-1/download)");
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      // B must never receive A's body or its attachment URL.
      expect(store().inputDrafts["session-b"]).toBe("B's own words");
      // The upload result belongs to the draft it was started in.
      expect(store().inputDrafts["session-a"]).toBe(
        "look at this ![](/api/attachments/att-1/download)",
      );
    });

    it("binds an attachment dropped while the editor is still pinned to the source draft", async () => {
      store().activeSessionId = "session-a";
      mockApiUploadFile.mockImplementation(async () => makeUpload("att-2", "second.png"));
      const { rerender } = render(element({ uploadEnabled: true }));

      // An upload is already in flight, so Guard 0 pins the editor to A's
      // document.
      beginUpload("first ![](blob:one)");
      store().activeSessionId = "session-b";
      rerender(element({ uploadEnabled: true }));

      // The composer still shows A's document, so a file dropped now lands in
      // A's body — its attachment row has to bind to A, or the body and the
      // staged attachment end up in different drafts.
      await act(async () => {
        fireEvent.drop(screen.getByTestId("editor-content"), {
          dataTransfer: { files: [new File(["x"], "second.png", { type: "image/png" })] },
        });
        await Promise.resolve();
      });

      // The engine snapshots the LOADED draft as the upload target at pick
      // time — the placeholder (and its settle) file under A, never B.
      const addUpload = (
        useChatStore.getState() as unknown as {
          addInputDraftUpload: ReturnType<typeof vi.fn>;
        }
      ).addInputDraftUpload;
      expect(addUpload).toHaveBeenCalledWith(
        "session-a",
        expect.objectContaining({ status: "uploading", filename: "second.png" }),
      );
      expect(addUpload).not.toHaveBeenCalledWith("session-b", expect.anything());
    });

    it("refuses to send while the composer still holds the source draft's document", () => {
      // The upload gate covers most of the pinned window, but not the sliver
      // between the upload's final dispatch (uploading node gone, so
      // `hasActiveUploads()` is already false) and the re-render that adopts —
      // React flushes that update on a scheduler task, so a click can land
      // first. Sending then would post A's text into B's session.
      store().activeSessionId = "session-a";
      const onSend = vi.fn();
      const { rerender } = render(element({ onSend }));

      beginUpload("A's words ![](blob:one)");
      store().activeSessionId = "session-b";
      rerender(element({ onSend }));

      // Upload's node is gone, but no transaction has re-rendered us yet, so
      // the adopt has not run: the editor still holds A.
      editorState.uploadingNodes = [];
      act(() => {
        latestEditorOptions.current?.onUpdate?.({ editor: editorInstance.current });
      });

      // Mod+Enter, which skips the SubmitButton (and its disabled state)
      // entirely — the only way to actually reach handleSend in this window.
      act(() => {
        capturedExtOptions.current?.onSubmitRef?.current?.();
      });

      expect(onSend).not.toHaveBeenCalled();
    });

    it("loads the target draft once the upload guard clears", () => {
      store().activeSessionId = "session-a";
      store().inputDrafts["session-b"] = "B's own words";
      const { rerender } = render(element());

      beginUpload("uploading ![](blob:local-preview)");
      store().activeSessionId = "session-b";
      rerender(element());

      // Guard 0 blocks the sync while the upload runs — and it CONSUMES the
      // defaultValue change (lastDefaultValueRef advances before the guard), so
      // nothing re-applies it later on its own.
      mockSetContent.mockReset();

      finishUpload("uploaded ![](/api/attachments/att-1/download)");
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      // The composer must end up showing B's draft, not A's document.
      expect(mockSetContent).toHaveBeenCalled();
    });
  });

  it("does not strand the last keystrokes when a lazy session create re-keys the draft mid-compose", () => {
    // First send / first upload in a New Chat flips activeSessionId null → uuid
    // under a live editor. Those bytes were typed in the New Chat slot, so they
    // must land there, not be dropped or filed under the new session.
    const { rerender } = render(element());
    type("creating a session with this");

    store().activeSessionId = "session-new";
    rerender(element());

    expect(store().inputDrafts["__new__"]).toBe("creating a session with this");
    expect(store().inputDrafts["session-new"]).toBeUndefined();
  });
});
