import type { QueryClient } from "@tanstack/react-query";
import { inboxPath } from "../paths/account";
import { paths } from "../paths/paths";
import type { Workspace } from "../types";
import { workspaceListOptions } from "../workspace/queries";
import type { SystemNotificationPayload } from "../platform/system-notification";

/** System messages carry their source identity; never borrow the active workspace.
 * Route from the current directory snapshot when available. A cold directory
 * stays on the original workspace URL so its route can resolve without an
 * asynchronous shell callback racing later user navigation.
 */
export function systemNotificationInboxPath(
  client: QueryClient,
  payload: Pick<SystemNotificationPayload, "slug" | "itemId" | "issueKey">,
): string | null {
  if (!payload.slug) return null;
  const fallback = `${paths.workspace(payload.slug).inbox()}?issue=${encodeURIComponent(payload.issueKey)}&item=${encodeURIComponent(payload.itemId)}`;
  const workspaces = client.getQueryData<Workspace[]>(workspaceListOptions().queryKey);
  const workspace = workspaces?.find((item) => item.slug === payload.slug);
  if (!workspace) return fallback;
  try {
    return inboxPath({ source: "workspace", workspaceId: workspace.id, inboxFilter: "all",
      itemId: payload.itemId, issueId: payload.issueKey === payload.itemId ? null : payload.issueKey });
  } catch {
    // Older notifications can carry a human issue identifier; the legacy
    // route resolves it in its source workspace while retaining the item ID.
    return fallback;
  }
}
