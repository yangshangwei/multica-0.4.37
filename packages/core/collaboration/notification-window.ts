import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import { isNotificationWindowPosition } from "../paths/account";
import { compareInboxInstants } from "../inbox/time-order";
import {
  CollaborationNotificationSchema,
  matchesCollaborationNotificationView,
  validPinnedNotificationRepresentatives,
  type CollaborationNotification,
} from "./content-schema";
import { COLLABORATION_NOTIFICATION_VIEWS, type CollaborationNotificationView } from "./notification-view";

export interface CollaborationNotificationWindowRequest { anchor?: string; position?: string; newerCursor?: string; cursor?: string }
const token = z.string().refine(isNotificationWindowPosition);
const coordinateSchema = z.object({ version: z.literal(1), viewer_id: z.uuid(), view: z.enum(COLLABORATION_NOTIFICATION_VIEWS),
  direction: z.enum(["position", "newer", "older"]), created_at: z.iso.datetime({ offset: true }), id: z.uuid(),
  center_at: z.iso.datetime({ offset: true }), center_id: z.uuid() });

/** Reads public coordinates only; the server alone verifies the signature and authority. */
export function notificationWindowCoordinate(value: string) {
  if (!isNotificationWindowPosition(value)) return null;
  try {
    const payload = value.split(".")[1]!;
    const json: unknown = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    const parsed = coordinateSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export const CollaborationNotificationWindowSchema = z.object({
  window_version: z.literal(1), view: z.enum(COLLABORATION_NOTIFICATION_VIEWS), anchor_id: z.uuid().nullable(),
  position_cursor: token, newer_cursor: token.nullable(), next_cursor: token.nullable(),
  unread_count: z.number().int().nonnegative().safe(), items: z.array(CollaborationNotificationSchema).max(50),
  pinned_items: z.array(CollaborationNotificationSchema).max(50).optional(),
}).refine((page) => page.items.every((item) =>
  (item.can_open || item.issue_id === null) &&
  matchesCollaborationNotificationView(item, page.view)))
  .refine((page) => validPinnedNotificationRepresentatives(page.pinned_items, page.view))
  .refine((page) => new Set(page.items.map((item) => item.id)).size === page.items.length)
  .refine((page) => page.items.every((item, index) => index === 0 || compareNotificationPosition(page.items[index - 1]!, item) > 0));
export type CollaborationNotificationWindow = z.infer<typeof CollaborationNotificationWindowSchema>;

export function compareNotificationPosition(a: Pick<CollaborationNotification, "created_at" | "id">, b: Pick<CollaborationNotification, "created_at" | "id">): number {
  return compareInboxInstants(a.created_at, b.created_at) || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1);
}

export function parseCollaborationNotificationWindow(value: unknown, view: CollaborationNotificationView, request: CollaborationNotificationWindowRequest = {}): CollaborationNotificationWindow | null {
  const schema = CollaborationNotificationWindowSchema.refine((page) => {
    if (page.view !== view || (request.anchor ? page.anchor_id !== request.anchor.toLowerCase() : page.anchor_id !== null)) return false;
    if (request.anchor && !page.items.some((item) => item.id === request.anchor?.toLowerCase())) return false;
    const center = notificationWindowCoordinate(page.position_cursor);
    if (!center || center.direction !== "position" || center.view !== view || center.id !== center.center_id || center.created_at !== center.center_at) return false;
    if (request.anchor && center.id !== request.anchor.toLowerCase()) return false;
    if (request.position && page.position_cursor !== request.position) return false;
    for (const [raw, direction] of [[page.newer_cursor, "newer"], [page.next_cursor, "older"]] as const) {
      if (!raw) continue;
      const coordinate = notificationWindowCoordinate(raw);
      const boundary = direction === "newer" ? page.items[0] : page.items.at(-1);
      if (!coordinate || coordinate.direction !== direction || coordinate.view !== view || coordinate.viewer_id !== center.viewer_id ||
        coordinate.center_at !== center.created_at || coordinate.center_id !== center.id || !boundary ||
        compareNotificationPosition(coordinate, boundary) !== 0) return false;
    }
    const requestedCursor = request.newerCursor ?? request.cursor;
    if (requestedCursor) {
      const boundary = notificationWindowCoordinate(requestedCursor);
      const direction = request.newerCursor ? "newer" : "older";
      if (!boundary || boundary.direction !== direction || boundary.view !== view || boundary.viewer_id !== center.viewer_id ||
        boundary.center_id !== center.id || boundary.center_at !== center.created_at) return false;
      if (!page.items.every((item) => direction === "newer" ? compareNotificationPosition(item, boundary) > 0 : compareNotificationPosition(item, boundary) < 0)) return false;
    }
    return true;
  });
  return parseWithFallback<CollaborationNotificationWindow | null>(value, schema, null, { endpoint: "collaboration notification window", redact: true });
}

/**
 * Merge overlapping refreshed boundaries without duplicating notification
 * identities. A page's pinned representatives join the list so a pinned task
 * older than the loaded window still renders in the pinned section.
 */
export function flattenNotificationPages(pages: readonly { items: CollaborationNotification[]; pinned_items?: CollaborationNotification[] }[]): CollaborationNotification[] {
  const seen = new Set<string>();
  return pages.flatMap((page) => [...page.items, ...(page.pinned_items ?? [])].filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id); return true;
  }));
}
