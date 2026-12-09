import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { isSelectionScopeCurrent, type SelectionScope } from "../selection-actions";

/** A selected conversation must remain private, readable and in the captured identity. */
export function selectionChatSessionOptions(scope: SelectionScope, sessionId: string) {
  const apiScope = api.getSessionScope();
  return queryOptions({
    queryKey: ["selection-chat-session", scope.server, scope.viewerId, scope.workspaceId, scope.generation, sessionId],
    queryFn: async ({ signal }) => {
      const current = () => isSelectionScopeCurrent(scope) && api.getSessionScope() === apiScope;
      if (!current()) throw new DOMException("Selection scope changed", "AbortError");
      const session = await api.getChatSession(sessionId, { workspaceId: scope.workspaceId, signal });
      if (!current()) throw new DOMException("Selection scope changed", "AbortError");
      return session.id === sessionId && session.workspace_id === scope.workspaceId &&
        session.creator_id === scope.viewerId && !session.channel_source && session.status !== "archived" ? session : null;
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
