import { z } from "zod";
import { api } from "../../api";
import { defaultStorage } from "../../platform/storage";
import { abortUpload } from "../../drafts/upload-coordinator";
import { registerDraftCleanup } from "../../drafts/cleanup-registry";
import { selectionScopeKey, type SelectionScope } from "../../selection-actions/types";
import { createIssueDraftStore, type IssueDraftStoreHook } from "./draft-store";

const STORAGE_KEY = "multica_selection_issue_drafts";
const schema = z.record(z.string(), z.string());
const stores = new Map<string, IssueDraftStoreHook>();
let generation = 0;

/** A pinned domain draft, shared by its form and uploads even after unmount. */
export function getSelectionIssueDraftStore(scope: SelectionScope, operationId: string): IssueDraftStoreHook {
  const key = JSON.stringify([selectionScopeKey(scope), operationId]);
  const cacheKey = `${api.getSessionScope()}:${generation}:${key}`;
  const cached = stores.get(cacheKey);
  if (cached) return cached;
  const capturedGeneration = generation;
  const session = api.getSessionScope();
  const current = () => generation === capturedGeneration && api.getSessionScope() === session;
  const read = () => {
    const raw = defaultStorage.getItem(STORAGE_KEY);
    return raw ? schema.parse(JSON.parse(raw)) : {};
  };
  const store = createIssueDraftStore(key, {
    getItem: () => current() ? read()[key] ?? null : null,
    setItem: (_, value) => {
      if (current()) defaultStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), [key]: value }));
    },
    removeItem: () => {
      if (!current()) return;
      const data = read();
      delete data[key];
      defaultStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    },
  });
  stores.set(cacheKey, store);
  return store;
}

/** Called only for explicit discard or acknowledged completion of this operation. */
export function clearSelectionIssueDraft(scope: SelectionScope, operationId: string): void {
  const store = getSelectionIssueDraftStore(scope, operationId);
  for (const upload of store.getState().draft.shared.attachments) {
    if (upload.status === "uploading") abortUpload(upload.clientUploadId);
  }
  store.getState().clearDraft();
  store.persist.clearStorage();
}

registerDraftCleanup({
  storageKey: STORAGE_KEY,
  workspaceScoped: false,
  resetInMemory: () => {
    generation++;
    for (const store of stores.values()) store.getState().clearDraft();
    stores.clear();
  },
});
