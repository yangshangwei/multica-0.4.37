import { isCollaborationNotificationView, type CollaborationNotificationView } from "../collaboration/notification-view";

/** Account routes are independent of workspace membership and identifiers. */
export type AccountView = "current" | "participating";
export interface AccountTarget {
  issueId: string | null;
  commentId: string | null;
  runId?: string | null;
  /** Exact formal delivery; opens retained submission history when needed. */
  submissionId?: string | null;
  /** Exact information request or return, including an earlier exchange. */
  informationHandoffId?: string | null;
  anchor?: "description" | "memory";
  /** Exact shared-context version; implies the memory section. */
  memoryVersion?: string | null;
}

export interface AccountWorkbenchDestination extends AccountTarget {
  view: AccountView;
  administration?: true;
}

export interface AccountNotificationsDestination extends AccountTarget {
  view: "notifications";
  notificationView: CollaborationNotificationView;
  notificationId: string | null;
  administration?: never;
}

export type InboxSource = "workspace" | "collaboration";
export type InboxFilter = "all" | "unread" | "snoozed" | "archived";
export interface AccountInboxDestination extends AccountTarget {
  view: "inbox";
  /** A missing source is a fresh entry intent, never a default source. */
  source: InboxSource | null;
  workspaceId: string | null;
  inboxFilter: InboxFilter | null;
  itemId: string | null;
  notificationId: string | null;
  windowPosition: string | null;
  administration?: never;
}

export type AccountDestination = AccountWorkbenchDestination | AccountNotificationsDestination | AccountInboxDestination;

/** Position tokens are navigation coordinates, not an authorization grant. */
export function isNotificationWindowPosition(value: string): boolean {
  return value.length <= 2048 && /^ni1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(value);
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Shared-context versions are positive signed-64-bit decimal strings.
function memoryVersion(value: string): boolean {
  return /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

export function parseAccountPath(path: string): AccountDestination | null {
  if (!/^\/account(?:[?#]|$)/.test(path)) return null;
  const url = new URL(path, "https://account.invalid");
  if (url.pathname !== "/account" || url.origin !== "https://account.invalid") return null;
  const { searchParams: query } = url;
  if ([...query.keys()].some((key) => !["view", "issue", "administration", "filter", "notification", "source", "workspace", "item", "window"].includes(key) || query.getAll(key).length !== 1)) return null;
  const view = query.get("view") ?? "current";
  if (view !== "current" && view !== "participating" && view !== "notifications" && view !== "inbox") return null;
  if (view !== "inbox" && ["source", "workspace", "item", "window"].some((key) => query.has(key))) return null;
  if (view !== "notifications" && view !== "inbox" && (query.has("filter") || query.has("notification"))) return null;
  const notificationView = query.get("filter") ?? "unread";
  if (view !== "inbox" && !isCollaborationNotificationView(notificationView)) return null;
  const notificationId = query.get("notification");
  if (notificationId !== null && !uuid.test(notificationId)) return null;
  const issueId = query.get("issue");
  if (issueId !== null && !uuid.test(issueId)) return null;
  if (query.has("administration")) {
    if (query.get("administration") !== "collaboration" || view !== "current" || url.hash) return null;
    return { view, administration: true, issueId: issueId?.toLowerCase() ?? null, commentId: null };
  }
  const target = { issueId: issueId?.toLowerCase() ?? null, commentId: null };
  let inbox: AccountInboxDestination | null = null;
  if (view === "inbox") {
    const source = query.get("source");
    const workspaceId = query.get("workspace");
    const itemId = query.get("item");
    const windowPosition = query.get("window");
    const filter = query.get("filter");
    if (source !== null && source !== "workspace" && source !== "collaboration") return null;
    if (workspaceId !== null && !uuid.test(workspaceId)) return null;
    if (itemId !== null && !uuid.test(itemId)) return null;
    if (!source && (filter !== null || itemId !== null || notificationId !== null || issueId !== null || windowPosition !== null || url.hash)) return null;
    if (source === "workspace" && (!workspaceId || notificationId !== null || windowPosition !== null ||
      (filter !== null && !["all", "unread", "snoozed", "archived"].includes(filter)))) return null;
    if (source === "collaboration" && (itemId !== null || workspaceId !== null || (filter !== null && !isCollaborationNotificationView(filter)))) return null;
    if (windowPosition !== null && !isNotificationWindowPosition(windowPosition)) return null;
    inbox = { view, source, workspaceId: workspaceId?.toLowerCase() ?? null, itemId: itemId?.toLowerCase() ?? null,
      notificationId: notificationId?.toLowerCase() ?? null, windowPosition,
      inboxFilter: source ? (filter ?? (source === "workspace" ? "all" : "unread")) as InboxFilter : null, ...target };
  }
  const destination: AccountDestination = inbox ?? (view === "notifications"
    ? { view, notificationView: notificationView as CollaborationNotificationView, notificationId: notificationId?.toLowerCase() ?? null, ...target }
    : { view: view as AccountView, ...target });
  if (url.hash === "#description" || url.hash === "#memory") {
    return issueId ? { ...destination, anchor: url.hash === "#memory" ? "memory" : "description" } : null;
  }
  if (url.hash.startsWith("#memory-v")) {
    const version = url.hash.slice("#memory-v".length);
    return issueId && memoryVersion(version) ? { ...destination, memoryVersion: version } : null;
  }
  if (url.hash.startsWith("#run-")) {
    const runId = url.hash.slice("#run-".length);
    return issueId && uuid.test(runId) ? { ...destination, runId: runId.toLowerCase() } : null;
  }
  if (url.hash.startsWith("#delivery-")) {
    const submissionId = url.hash.slice("#delivery-".length);
    return issueId && uuid.test(submissionId) ? { ...destination, submissionId: submissionId.toLowerCase() } : null;
  }
  if (url.hash.startsWith("#information-")) {
    const informationHandoffId = url.hash.slice("#information-".length);
    return issueId && uuid.test(informationHandoffId) ? { ...destination, informationHandoffId: informationHandoffId.toLowerCase() } : null;
  }
  const commentId = url.hash ? url.hash.slice("#comment-".length) : null;
  if (url.hash && (!issueId || !url.hash.startsWith("#comment-") || !uuid.test(commentId ?? ""))) return null;
  return { ...destination, commentId: commentId?.toLowerCase() ?? null };
}

export function accountPath(input: Partial<AccountDestination> = {}): string {
  if ([input.runId, input.submissionId, input.informationHandoffId, input.commentId, input.anchor, input.memoryVersion].filter(Boolean).length > 1) throw new TypeError("Invalid account destination");
  const query = new URLSearchParams({ view: input.view ?? "current" });
  if (input.view === "notifications") {
    query.set("filter", input.notificationView ?? "unread");
    if (input.notificationId) query.set("notification", input.notificationId.toLowerCase());
  }
  if (input.view === "inbox") {
    if (input.source) query.set("source", input.source);
    if (input.workspaceId) query.set("workspace", input.workspaceId.toLowerCase());
    if (input.source) query.set("filter", input.inboxFilter ?? (input.source === "workspace" ? "all" : "unread"));
    else if (input.inboxFilter) throw new TypeError("Invalid account destination");
    if (input.itemId) query.set("item", input.itemId.toLowerCase());
    if (input.notificationId) query.set("notification", input.notificationId.toLowerCase());
    if (input.windowPosition) query.set("window", input.windowPosition);
  }
  if (input.administration) query.set("administration", "collaboration");
  if (input.issueId) query.set("issue", input.issueId.toLowerCase());
  const hash = input.informationHandoffId ? `#information-${input.informationHandoffId.toLowerCase()}`
    : input.submissionId ? `#delivery-${input.submissionId.toLowerCase()}` : input.runId ? `#run-${input.runId.toLowerCase()}`
    : input.commentId ? `#comment-${input.commentId.toLowerCase()}`
      : input.memoryVersion ? `#memory-v${input.memoryVersion}` : input.anchor ? `#${input.anchor}` : "";
  const path = `/account?${query}${hash}`;
  if (!parseAccountPath(path)) throw new TypeError("Invalid account destination");
  return path;
}

/** One tab, but independent scroll/view state for every selected issue and list. */
export function accountRouteKey(path: string): string | null {
  const parsed = parseAccountPath(path);
  if (!parsed) return null;
  if (parsed.view === "inbox") return inboxPath({ source: parsed.source, workspaceId: parsed.workspaceId,
    inboxFilter: parsed.inboxFilter, itemId: parsed.itemId, notificationId: parsed.notificationId,
    windowPosition: parsed.windowPosition, issueId: parsed.issueId });
  return parsed.view === "notifications"
    ? accountPath({ view: parsed.view, notificationView: parsed.notificationView, notificationId: parsed.notificationId, issueId: parsed.issueId })
    : accountPath({ view: parsed.view, issueId: parsed.issueId, administration: parsed.administration });
}

export function inboxPath(input: Omit<Partial<AccountInboxDestination>, "view"> = {}): string {
  return accountPath({ ...input, view: "inbox" });
}

export function legacyNotificationsToInbox(destination: AccountNotificationsDestination): AccountInboxDestination {
  return { ...destination, view: "inbox", source: "collaboration", workspaceId: null,
    inboxFilter: destination.notificationView, itemId: null, windowPosition: null };
}
