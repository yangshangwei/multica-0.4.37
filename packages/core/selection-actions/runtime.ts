import { api } from "../api";
import { useAuthStore } from "../auth";
import { defaultStorage } from "../platform/storage";
import { getCurrentWsId, registerForWorkspaceRehydration } from "../platform/workspace-storage";
import { registerDraftCleanup } from "../drafts/cleanup-registry";
import { createSelectionActionStore, SELECTION_STORAGE_KEY } from "./store";
import type { SelectionScope } from "./types";

let hostWorkspaceBinding: { token: symbol; workspaceId: string } | null = null;

export const useSelectionActionStore = createSelectionActionStore({
  storage: defaultStorage,
  getIdentity: () => {
    const auth = useAuthStore.getState?.();
    const workspaceId = getCurrentWsId() ?? hostWorkspaceBinding?.workspaceId ?? null;
    return auth?.status === "authenticated" && auth.user?.id && workspaceId
      ? { server: api.getBaseUrl() || "same-origin", viewerId: auth.user.id, workspaceId }
      : null;
  },
});

/** Bind an explicit workspace panel host (e.g. unified account inbox) when no route workspace is active. */
export function bindSelectionHostWorkspace(workspaceId: string): () => void {
  const token = Symbol("selection-host-workspace");
  const prevWorkspaceId = hostWorkspaceBinding?.workspaceId ?? null;
  hostWorkspaceBinding = { token, workspaceId };
  if (prevWorkspaceId !== workspaceId && !getCurrentWsId()) {
    useSelectionActionStore.getState().reset();
  }
  return () => {
    if (hostWorkspaceBinding?.token !== token) return;
    hostWorkspaceBinding = null;
    if (!getCurrentWsId()) {
      useSelectionActionStore.getState().reset();
    }
  };
}
export const captureSelectionScope = (workspaceId?: string, viewerId?: string) =>
  useSelectionActionStore.getState().captureScope(workspaceId, viewerId);
export const isSelectionScopeCurrent = (scope: SelectionScope) => useSelectionActionStore.getState().isCurrent(scope);

registerForWorkspaceRehydration(() => {
  const store = useSelectionActionStore.getState();
  store.reset();
  const scope = store.captureScope();
  if (scope) void useSelectionActionStore.getState().hydrate(scope);
});
registerDraftCleanup({ storageKey: SELECTION_STORAGE_KEY, workspaceScoped: false, resetInMemory: () => useSelectionActionStore.getState().reset() });
