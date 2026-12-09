import { useEffect } from "react";
import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { ApiError } from "../api";
import { useOptionalWS } from "../realtime/provider";
import { workspaceKeys } from "../workspace/queries";
import type { WSEventType } from "../types";

function belongsToWorkspace(key: QueryKey, workspaceId: string): boolean {
  return key[1] === workspaceId || key.length > 2 && key.at(-1) === workspaceId;
}

/** Revoke held private snapshots before asking the directory to remove the panel. */
export function denyInboxWorkspace(client: QueryClient, workspaceId: string): void {
  const predicate = (query: { queryKey: QueryKey }) => belongsToWorkspace(query.queryKey, workspaceId);
  void client.cancelQueries({ predicate }, { revert: false });
  const error = new ApiError("Workspace access denied", 403, "Forbidden");
  for (const query of client.getQueryCache().findAll({ predicate })) {
    query.setData(undefined, { manual: true, updatedAt: 0 });
    query.setState({ data: undefined, dataUpdatedAt: 0, error, status: "error" });
  }
  void client.invalidateQueries({ queryKey: workspaceKeys.list() });
  void client.invalidateQueries({ queryKey: ["inbox-entry"] });
}

/** Reuses the account socket's existing, membership-checked workspace room. */
export function useWorkspaceInboxRealtime(workspaceId: string | null): void {
  const client = useQueryClient();
  const transport = useOptionalWS();
  const subscribe = transport?.subscribe;
  const subscribeScope = transport?.subscribeScope;
  const authenticated = transport?.onAuthenticated;
  useEffect(() => {
    if (!workspaceId || !subscribe || !subscribeScope || !authenticated) return;
    const refresh = () => {
      void client.invalidateQueries({ predicate: (query) => belongsToWorkspace(query.queryKey, workspaceId) });
      void client.invalidateQueries({ queryKey: ["inbox-entry"] });
    };
    const unsubscribe = [subscribeScope("workspace", workspaceId), authenticated(refresh)];
    const events: WSEventType[] = [
      "issue:updated", "issue:deleted", "issue_attachments:changed", "issue_labels:changed",
      "issue_metadata:changed", "issue_properties:changed", "task:completed", "task:failed",
      "task:dispatch", "member:added", "member:updated", "member:removed", "agent:status",
      "agent:created", "agent:archived", "agent:restored", "property:created", "property:updated",
    ];
    for (const event of events) unsubscribe.push(subscribe(event, refresh));
    unsubscribe.push(subscribe("subscribe_error", (payload) => {
      if (payload && typeof payload === "object" && "scope" in payload && payload.scope === "workspace" &&
        "id" in payload && payload.id === workspaceId && "error" in payload && payload.error === "forbidden") denyInboxWorkspace(client, workspaceId);
    }));
    unsubscribe.push(subscribe("collaboration:source_access_changed", (payload) => {
      if (payload && typeof payload === "object" && "workspace_id" in payload && payload.workspace_id === workspaceId) denyInboxWorkspace(client, workspaceId);
    }));
    unsubscribe.push(subscribe("workspace:deleted", (payload) => {
      if (payload && typeof payload === "object" && "workspace_id" in payload && payload.workspace_id === workspaceId) denyInboxWorkspace(client, workspaceId);
    }));
    return () => { for (const dispose of unsubscribe) dispose(); };
  }, [client, workspaceId, subscribe, subscribeScope, authenticated]);
}
