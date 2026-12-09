import { create } from "zustand";
import { z } from "zod";
import { api } from "../api";
import { defaultStorage } from "../platform/storage";
import { registerDraftCleanup } from "../drafts/cleanup-registry";
import { attachmentToDraftUpload, normalizeStoredUploads, type DraftUpload } from "../drafts/draft-upload";
import type { ChatState } from "./store";
import { abortUpload } from "../drafts/upload-coordinator";
import { isSelectionScopeCurrent, selectionScopeKey, type SelectionOperation, type SelectionScope } from "../selection-actions";

const STORAGE_KEY = "multica_selection_chat_drafts";
const storedSchema = z.record(z.string(), z.object({ body: z.string(), uploads: z.array(z.unknown()) }));
export type ChatComposerDraftState = Pick<ChatState,
  "inputDrafts" | "inputDraftAttachments" | "setInputDraft" | "setInputDraftAttachments" |
  "appendToInputDraft" | "addInputDraftUpload" | "settleInputDraftUpload" | "failInputDraftUpload" |
  "removeInputDraftUpload" | "clearInputDraft"
>;
type SelectionChatDraftState = ChatComposerDraftState & { isCurrent: () => boolean; storageError: boolean; discard: () => void };
const stores = new Map<string, ReturnType<typeof createSelectionChatDraftStore>>();
let generation = 0;

/** The selected workspace's global chat maps must never own a pending Ask upload. */
function createSelectionChatDraftStore(scope: SelectionScope, operationId: string) {
  const slot = `selection:${operationId}`;
  const key = JSON.stringify([selectionScopeKey(scope), operationId]);
  const session = api.getSessionScope();
  const ownerGeneration = generation;
  let discarded = false;
  const current = () => !discarded && ownerGeneration === generation && session === api.getSessionScope() &&
    (api.getBaseUrl() || "same-origin") === scope.server;
  const read = () => {
    try {
      return storedSchema.parse(JSON.parse(defaultStorage.getItem(STORAGE_KEY) ?? "{}"));
    } catch {
      // Preserve the unreadable value for recovery. Do not overwrite another
      // workspace's drafts just because this composer cannot hydrate them.
      return null;
    }
  };
  const stored = read();
  const initial = stored?.[key];
  return create<SelectionChatDraftState>((set, get) => {
    const write = (body: string, uploads: DraftUpload[]) => {
      if (!current()) return;
      const all = read();
      let storageError = all === null;
      if (all) {
        if (body || uploads.length) all[key] = { body, uploads };
        else delete all[key];
        try {
          defaultStorage.setItem(STORAGE_KEY, JSON.stringify(all));
        } catch {
          storageError = true;
        }
      }
      // Keep the live question and upload results even when device storage is
      // unavailable. The composer surfaces that it must remain open.
      set({ inputDrafts: body ? { [slot]: body } : {}, inputDraftAttachments: uploads.length ? { [slot]: uploads } : {}, storageError });
    };
    const uploads = () => get().inputDraftAttachments[slot] ?? [];
    const body = () => get().inputDrafts[slot] ?? "";
    return {
      inputDrafts: initial?.body ? { [slot]: initial.body } : {},
      inputDraftAttachments: initial ? { [slot]: normalizeStoredUploads(initial.uploads) } : {},
      isCurrent: current,
      storageError: stored === null,
      discard: () => { write("", []); discarded = true; },
      setInputDraft: (draftKey, value) => { if (draftKey === slot) write(value, uploads()); },
      setInputDraftAttachments: (draftKey, value) => { if (draftKey === slot) write(body(), value); },
      appendToInputDraft: (draftKey, markdown) => {
        if (draftKey === slot) write(body().trim() ? `${body().trimEnd()}\n\n${markdown}` : markdown, uploads());
      },
      addInputDraftUpload: (draftKey, upload) => {
        if (draftKey === slot && !uploads().some(u => u.clientUploadId === upload.clientUploadId)) write(body(), [...uploads(), upload]);
      },
      settleInputDraftUpload: (draftKey, id, attachment) => {
        if (!current() || draftKey !== slot || !uploads().some(u => u.clientUploadId === id)) return;
        // Reject the complete settlement, including the coordinator's editor
        // writeback. Silently ignoring only the attachment row is insufficient.
        if (attachment.workspace_id !== scope.workspaceId) throw new Error("Attachment belongs to another workspace");
        write(body(), uploads().map(u => u.clientUploadId === id ? { ...attachmentToDraftUpload(attachment), clientUploadId: id } : u));
      },
      failInputDraftUpload: (draftKey, id, error) => {
        if (draftKey === slot) write(body(), uploads().map(u => u.clientUploadId === id ? { ...u, status: "failed", error } : u));
      },
      removeInputDraftUpload: (draftKey, id) => { if (draftKey === slot) write(body(), uploads().filter(u => u.clientUploadId !== id)); },
      clearInputDraft: (draftKey) => { if (draftKey === slot) write("", []); },
    };
  });
}

/** Cached through workspace switches; a new process normalizes interrupted uploads. */
export function getSelectionChatDraftStore(scope: SelectionScope, operationId: string) {
  const key = JSON.stringify([api.getSessionScope(), generation, selectionScopeKey(scope), operationId]);
  let store = stores.get(key);
  if (!store) { store = createSelectionChatDraftStore(scope, operationId); stores.set(key, store); }
  return store;
}

registerDraftCleanup({ storageKey: STORAGE_KEY, workspaceScoped: false, resetInMemory: () => {
  generation++;
  for (const store of stores.values()) store.setState({ inputDrafts: {}, inputDraftAttachments: {} });
  stores.clear();
} });

/** Explicit discard only. Quote targets and ordinary drafts are never ours to delete. */
export function discardSelectionChatDraft(operation: SelectionOperation): boolean {
  if (operation.action !== "ask" || !isSelectionScopeCurrent(operation.scope) ||
    operation.status === "submitting" || operation.status === "unknown") return false;
  const chat = getSelectionChatDraftStore(operation.scope, operation.id).getState();
  for (const upload of chat.inputDraftAttachments[operation.draftKey] ?? []) abortUpload(upload.clientUploadId);
  chat.discard();
  return true;
}
