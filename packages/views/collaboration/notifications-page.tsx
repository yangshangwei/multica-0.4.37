"use client";

import { PageGuideEntry } from "../help/page-guide-entry";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Archive, ArrowLeft, Bell, Check, Inbox, RefreshCw } from "lucide-react";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type UseInfiniteQueryResult } from "@tanstack/react-query";
import type { ApiClient } from "@multica/core/api";
import { collaborationInboxDestination } from "@multica/core/inbox";
import { COLLABORATION_NOTIFICATION_VIEWS, collaborationNotificationAnchorOptions, collaborationNotificationsOptions, flattenNotificationPages, isCollaborationNotificationView, isCollaborationDenied, useCollaborationScope, useUpdateCollaborationNotification, type CollaborationNotification, type CollaborationNotificationView, type CollaborationScope } from "@multica/core/collaboration";
import { useCollaborationRealtime } from "@multica/core/realtime";
import { accountPath, inboxPath, legacyNotificationsToInbox, parseAccountPath, type AccountInboxDestination, type AccountNotificationsDestination } from "@multica/core/paths";
import { Button, buttonVariants } from "@multica/ui/components/ui/button";
import { Skeleton } from "@multica/ui/components/ui/skeleton";
import { useIsCompact } from "@multica/ui/hooks/use-mobile";
import { AppLink, currentPath, rowLinkInteractiveProps, useNavigation, useRowLink } from "../navigation";
import { useLocale, useT, useTimeAgo } from "../i18n";
import { PAGE_GUTTER, PageHeader } from "../layout/page-header";
import { useScrollRestorationAdapter } from "../platform/scroll-restoration";
import { CollaborationDetail } from "./collaboration-detail";
import { recoverFocus } from "./focus";
import { useCollaborationNotificationLabel } from "./notifications";
import { CollaborationQueryState } from "./query-state";
import { CollaborationWelcome } from "./collaboration-welcome";
import { cn } from "@multica/ui/lib/utils";

type NotificationPage = NonNullable<Awaited<ReturnType<ApiClient["getCollaborationNotifications"]>>>;
type NotificationsQuery = UseInfiniteQueryResult<InfiniteData<NotificationPage>>;
type NotificationDestination = AccountInboxDestination & { inboxFilter: CollaborationNotificationView };
type AnchorRead = { pending: boolean; error: Error | null; retry: () => void };

/** Notification identity and exact content stay route-owned across confirmed writes. */
export function CollaborationNotificationsPage({ destination: input, embedded = false, headerSlot, isAnchorCommitAllowed }: {
  destination: AccountInboxDestination | AccountNotificationsDestination; embedded?: boolean;
  headerSlot?: ReactNode;
  /** The host fences source/workspace navigation before its route has committed. */
  isAnchorCommitAllowed?: () => boolean;
}) {
  const destination = useMemo<NotificationDestination>(() => {
    const inbox = input.view === "notifications" ? legacyNotificationsToInbox(input) : input;
    return { ...inbox, inboxFilter: isCollaborationNotificationView(inbox.inboxFilter) ? inbox.inboxFilter : "unread" };
  }, [input]);
  const { t } = useT("collaboration");
  const scope = useCollaborationScope();
  const client = useQueryClient();
  const navigation = useNavigation();
  const navigationDestination = parseAccountPath(currentPath(navigation));
  const renderedPath = accountPath(destination);
  const returnRestorationKey = navigation.isHistoryTraversal || navigation.isScopeResume
    ? navigationDestination?.view === "inbox" && accountPath(navigationDestination) === renderedPath ||
      input.view === "notifications" && navigationDestination?.view === "notifications" && accountPath(navigationDestination) === accountPath(input)
      ? `${navigation.navigationKey ?? 0}:${renderedPath}` : null
    : undefined;
  const needsAnchor = input.view === "inbox" && destination.notificationId !== null && destination.windowPosition === null;
  const anchor = useQuery({ ...collaborationNotificationAnchorOptions(client, scope, destination.inboxFilter, destination.notificationId ?? ""),
    enabled: scope.userId !== "" && needsAnchor });
  // Explicit links retain manual browsing when an older server lacks windows or
  // the selected notification has left its filter. Keep the positioning error;
  // protected detail reads still decide whether the original target is readable.
  const waitingForAnchor = needsAnchor && !(anchor.isError && !isCollaborationDenied(anchor.error));
  const query = useInfiniteQuery({ ...collaborationNotificationsOptions(client, scope, destination.inboxFilter, destination.windowPosition), enabled: scope.userId !== "" && !waitingForAnchor });
  const abandonedAnchor = useRef(false);
  const anchorNavigation = `${scope.apiScope}:${scope.userId}:${navigation.navigationKey ?? 0}:${renderedPath}`;
  const anchorAttempt = useRef({ key: anchorNavigation, attempt: navigation.getNavigationAttemptKey?.() });
  if (anchorAttempt.current.key !== anchorNavigation) {
    anchorAttempt.current = { key: anchorNavigation, attempt: navigation.getNavigationAttemptKey?.() };
  }
  useEffect(() => { abandonedAnchor.current = false; }, [anchorNavigation]);
  useEffect(() => {
    if (!needsAnchor || !anchor.data || abandonedAnchor.current || navigation.getNavigationAttemptKey?.() !== anchorAttempt.current.attempt || isAnchorCommitAllowed?.() === false || navigationDestination?.view !== "inbox" || accountPath(navigationDestination) !== renderedPath) return;
    const position = anchor.data.position_cursor;
    const options = collaborationNotificationsOptions(client, scope, destination.inboxFilter, position);
    client.setQueryData(options.queryKey, { pages: [{ ...anchor.data, anchor_id: null }], pageParams: [undefined] });
    abandonedAnchor.current = true;
    const selected = anchor.data.items.find((item) => item.id === destination.notificationId);
    const verified = selected?.can_open === false ? collaborationInboxDestination(selected, destination.inboxFilter) : destination;
    navigation.replace(inboxPath({ ...verified, windowPosition: position }));
  }, [anchor.data, anchorNavigation, client, destination, isAnchorCommitAllowed, navigation, navigationDestination, needsAnchor, renderedPath, scope]);
  const retryRead = () => needsAnchor ? waitingForAnchor ? anchor.refetch() : Promise.all([anchor.refetch(), query.refetch()]) : query.refetch();
  const anchorRead: AnchorRead | undefined = needsAnchor ? { pending: anchor.isPending, error: !waitingForAnchor && query.error ? query.error : anchor.error, retry: () => { void retryRead(); } } : undefined;
  const items = waitingForAnchor ? [] : flattenNotificationPages(query.data?.pages ?? []);
  const selected = items.find((item) => item.id === destination.notificationId);
  const hasSelection = destination.notificationId !== null;
  // Wait for the list's protected read. A known denied/mismatched notification
  // never mounts or subscribes to its route's private issue. A target beyond
  // loaded pages can still use the canonical issue-access boundary.
  const readableIssueId = hasSelection && !waitingForAnchor && query.data && !isCollaborationDenied(query.error) && destination.issueId &&
    (!selected || selected.can_open === true && selected.kind !== "removed" && selected.issue_id === destination.issueId) ? destination.issueId : null;
  useCollaborationRealtime(scope, readableIssueId);
  const compact = useIsCompact();
  const identity = `${scope.apiScope}:${scope.userId}`;
  const listRoot = useRef<HTMLElement>(null);
  const detailRoot = useRef<HTMLElement>(null);
  const backLink = useRef<HTMLAnchorElement>(null);
  const previousSelection = useRef(destination.notificationId);
  useEffect(() => {
    if (previousSelection.current === destination.notificationId) return;
    previousSelection.current = destination.notificationId;
    if (compact && hasSelection && (document.activeElement === document.body || listRoot.current?.contains(document.activeElement))) backLink.current?.focus({ preventScroll: true });
    if (!hasSelection) recoverFocus(() => listRoot.current);
  }, [compact, hasSelection, destination.notificationId]);
  const unread = waitingForAnchor ? undefined : query.data?.pages[0]?.unread_count;
  const selectedOutside = query.isSuccess && !query.hasNextPage && !query.hasPreviousPage && !selected && readableIssueId !== null;
  const notificationLabel = useCollaborationNotificationLabel();
  const showWelcome = !needsAnchor && !destination.windowPosition && query.isSuccess && !query.hasNextPage && !query.hasPreviousPage && items.length === 0 && !hasSelection && destination.issueId === null;
  const backHref = inboxPath({ source: "collaboration", inboxFilter: destination.inboxFilter, windowPosition: destination.windowPosition });
  function restoreActionFocus(row: HTMLElement | null) {
    recoverFocus(() => row?.querySelector<HTMLElement>("a, button:not(:disabled)"), () => listRoot.current, () => backLink.current, () => detailRoot.current);
  }
  return <section className="flex h-full min-h-0 min-w-0 flex-col bg-background text-foreground" onClickCapture={(event) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.target instanceof Element && event.target.closest("a[href]")) abandonedAnchor.current = true;
  }}>
    {!embedded && <PageHeader>
      <Bell aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 items-center gap-2"><h1 className="min-w-0 truncate text-body font-medium">{t(($) => $.notifications.title)}</h1>
        <PageGuideEntry context={{ id: "collaboration-notifications", variant: destination.inboxFilter }} />
      </div>
      {unread !== undefined && unread > 0 && <span className="shrink-0 text-caption tabular-nums text-muted-foreground">{t(($) => $.page.unread, { count: unread })}</span>}
      <Button type="button" size="icon" variant="ghost" aria-label={t(($) => $.notifications.refresh)} title={t(($) => $.notifications.refresh)}
        className="pointer-coarse:min-h-11 pointer-coarse:min-w-11" disabled={needsAnchor ? anchor.isFetching : query.isFetching} onClick={() => void retryRead()}><RefreshCw aria-hidden="true" className="size-4" /></Button>
    </PageHeader>}
    {!embedded && <div className={`${PAGE_GUTTER} shrink-0 space-y-3 py-3`}>
      <p className="text-caption text-muted-foreground">{t(($) => $.notifications.description)}</p>
      <nav aria-label={t(($) => $.notifications.views)} className="flex min-w-0 flex-wrap gap-1">
        {COLLABORATION_NOTIFICATION_VIEWS.map((view) => <AppLink key={view} href={inboxPath({ source: "collaboration", inboxFilter: view })}
          aria-current={destination.inboxFilter === view ? "page" : undefined}
          className="inline-flex min-h-8 items-center rounded-md px-3 py-2 text-body text-muted-foreground hover:bg-accent hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
          {t(($) => $.notifications.filters[view])}
        </AppLink>)}
      </nav>
      {destination.windowPosition && <AppLink href={inboxPath({ source: "collaboration", inboxFilter: destination.inboxFilter })}
        className="inline-flex min-h-8 items-center rounded-sm text-caption text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">{t(($) => $.notifications.returnLatest)}</AppLink>}
    </div>}
    <div className={cn("grid min-h-0 flex-1 grid-cols-1 grid-rows-1", !showWelcome && "lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]")}>
      {embedded ? <div
        aria-hidden={compact && hasSelection || undefined}
        inert={compact && hasSelection}
        className={cn(
          destination.notificationId ? "invisible lg:visible" : "visible",
          "col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col",
          !showWelcome && "lg:border-r lg:border-border",
        )}
      >
        {headerSlot}
        <div className="shrink-0 space-y-1.5 border-b px-3 pb-2">
          <nav aria-label={t(($) => $.notifications.views)} className="flex min-w-0 flex-wrap items-center gap-1">
            {COLLABORATION_NOTIFICATION_VIEWS.map((view) => <AppLink key={view} href={inboxPath({ source: "collaboration", inboxFilter: view })}
              aria-current={destination.inboxFilter === view ? "page" : undefined}
              className="inline-flex h-7 items-center rounded-md px-2 text-caption text-muted-foreground hover:bg-accent hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
              {t(($) => $.notifications.filters[view])}
            </AppLink>)}
            <Button type="button" size="icon-sm" variant="ghost" className="ml-auto text-muted-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              aria-label={t(($) => $.notifications.refresh)} title={t(($) => $.notifications.refresh)} disabled={needsAnchor ? anchor.isFetching : query.isFetching} onClick={() => void retryRead()}><RefreshCw aria-hidden="true" className="size-3.5" /></Button>
          </nav>
          {destination.windowPosition && <AppLink href={inboxPath({ source: "collaboration", inboxFilter: destination.inboxFilter })}
            className="inline-flex min-h-7 items-center rounded-sm text-caption text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">{t(($) => $.notifications.returnLatest)}</AppLink>}
        </div>
        <NotificationsList key={`${identity}:${destination.inboxFilter}:${destination.windowPosition ?? "latest"}`} scope={scope} query={query} anchorRead={anchorRead} items={items} destination={destination}
          root={listRoot} showWelcome={showWelcome} hidden={compact && hasSelection} embedded returnRestorationKey={returnRestorationKey} onActionSettled={restoreActionFocus} />
      </div> : <NotificationsList key={`${identity}:${destination.inboxFilter}:${destination.windowPosition ?? "latest"}`} scope={scope} query={query} anchorRead={anchorRead} items={items} destination={destination}
        root={listRoot} showWelcome={showWelcome} hidden={compact && hasSelection} returnRestorationKey={returnRestorationKey} onActionSettled={restoreActionFocus} />}
      {/* Overlapping compact cells retain real list geometry and its scroll offset. */}
      {!showWelcome && <div key={`${identity}:${destination.issueId ?? "notification"}`} aria-hidden={compact && !hasSelection || undefined} inert={compact && !hasSelection}
        className={`${hasSelection ? "visible" : "invisible lg:visible"} col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col lg:col-start-2`}>
        {hasSelection && <div className="shrink-0 border-b px-4 lg:hidden">
          <AppLink ref={backLink} href={backHref} className="inline-flex min-h-11 items-center gap-2 rounded-md text-body text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft aria-hidden="true" className="size-4" />{t(($) => $.notifications.back)}</AppLink>
        </div>}
        <section ref={detailRoot} data-tab-scroll-root="account-detail" tabIndex={-1} aria-label={t(($) => $.detail.title)}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto [overflow-anchor:none] px-4 pb-10 pt-4 outline-none lg:px-8">
        {hasSelection ? <>
          {selectedOutside && <p role="status" className="mb-6 text-caption text-muted-foreground">{t(($) => $.notifications.filteredOut)}</p>}
          {readableIssueId ? <CollaborationDetail key={`${identity}:${readableIssueId}`} scope={scope} destination={destination} returnRestorationKey={returnRestorationKey} />
            : (needsAnchor ? anchor.isPending : query.isPending) ? <p role="status" className="py-8 text-body text-muted-foreground">{t(($) => $.notifications.loading)}</p>
              : needsAnchor && anchor.error ? <CollaborationQueryState error={anchor.error} retry={() => void anchor.refetch()} />
                : query.error && !query.data ? <CollaborationQueryState error={query.error} retry={() => void query.refetch()} />
                : <p className="py-8 text-body text-muted-foreground">{selected?.kind === "removed" ? notificationLabel("removed") : t(($) => $.page.notificationUnavailable)}</p>}
        </> : <p className="mx-auto max-w-prose py-16 text-body text-muted-foreground">{t(($) => $.notifications.select)}</p>}
        </section>
      </div>}
    </div>
  </section>;
}

function NotificationsList({ scope, query, anchorRead, items, destination, root, hidden, showWelcome, embedded = false, returnRestorationKey, onActionSettled }: {
  scope: CollaborationScope; query: NotificationsQuery; anchorRead?: AnchorRead; items: CollaborationNotification[]; destination: NotificationDestination;
  root: RefObject<HTMLElement | null>; hidden: boolean; showWelcome: boolean; embedded?: boolean; returnRestorationKey?: string | null; onActionSettled: (row: HTMLElement | null) => void;
}) {
  const { t } = useT("collaboration");
  const restoration = useScrollRestorationAdapter();
  const restored = useRef(false);
  const consumedReturn = useRef<string | null>(null);
  const restoredReturn = useRef<{ key: string; hasMemento: boolean } | null>(null);
  const positionedSelection = useRef<string | null>(null);
  const prepend = useRef<{ data: NotificationsQuery["data"]; top: number; height: number } | null>(null);
  const visibleRow = useRef<{ id: string; offset: number; data: NotificationsQuery["data"] } | null>(null);
  const rememberVisibleRow = useCallback(() => {
    if (!root.current) return;
    const top = root.current.getBoundingClientRect().top;
    const row = [...root.current.querySelectorAll<HTMLElement>("[data-notification-id]")].find((item) => item.getBoundingClientRect().bottom > top);
    visibleRow.current = row ? { id: row.dataset.notificationId!, offset: row.getBoundingClientRect().top - top, data: query.data } : null;
  }, [query.data, root]);
  useLayoutEffect(() => {
    const before = prepend.current;
    if (!root.current) return;
    if (before && before.data !== query.data) {
      root.current.scrollTop = before.top + root.current.scrollHeight - before.height;
      prepend.current = null;
    } else if (!before && returnRestorationKey === undefined && visibleRow.current?.data !== query.data) {
      const saved = visibleRow.current;
      const target = saved && root.current.querySelector<HTMLElement>(`[data-notification-id="${saved.id}"]`);
      if (target) root.current.scrollTop += target.getBoundingClientRect().top - root.current.getBoundingClientRect().top - saved!.offset;
    }
    rememberVisibleRow();
  }, [query.data, rememberVisibleRow, returnRestorationKey, root]);
  useEffect(() => {
    if (anchorRead || !query.data || !root.current || returnRestorationKey === null) return;
    if (returnRestorationKey === undefined ? restored.current : consumedReturn.current === returnRestorationKey) return;
    const saved = restoration?.get("account-notifications-list");
    if (returnRestorationKey !== undefined || saved) root.current.scrollTop = saved?.top ?? 0;
    if (returnRestorationKey !== undefined) {
      consumedReturn.current = returnRestorationKey;
      restoredReturn.current = { key: returnRestorationKey, hasMemento: saved !== undefined };
    }
    restored.current = true;
  }, [anchorRead, query.data, restoration, root, returnRestorationKey]);
  useEffect(() => {
    const id = destination.notificationId;
    const positioningKey = `${returnRestorationKey ?? "initial"}:${id ?? ""}`;
    if (anchorRead || !query.data || !root.current || !id || positionedSelection.current === positioningKey || returnRestorationKey === null) return;
    if (returnRestorationKey !== undefined) {
      const restoredState = restoredReturn.current;
      if (restoredState?.key !== returnRestorationKey || restoredState.hasMemento) return;
    }
    const target = root.current.querySelector<HTMLElement>(`[data-notification-id="${id}"]`);
    if (!target) return;
    positionedSelection.current = positioningKey;
    const bounds = root.current.getBoundingClientRect();
    const row = target.getBoundingClientRect();
    // Move only this list's scroll root; native scrollIntoView can also move the page.
    if (row.top < bounds.top) root.current.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) root.current.scrollTop += row.bottom - bounds.bottom;
  }, [anchorRead, destination.notificationId, query.data, returnRestorationKey, root]);
  function loadNewer() {
    if (!root.current || query.isFetching) return;
    prepend.current = { data: query.data, top: root.current.scrollTop, height: root.current.scrollHeight };
    void query.fetchPreviousPage().then((result) => { if (result.isError) prepend.current = null; });
  }
  const pending = anchorRead?.pending ?? query.isPending;
  const error = anchorRead ? anchorRead.error : query.error;
  const retry = () => anchorRead ? anchorRead.retry() : query.isFetchPreviousPageError ? loadNewer() : void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch());
  return <section ref={root} onScroll={rememberVisibleRow} data-tab-scroll-root="account-notifications-list" tabIndex={-1} aria-label={t(($) => $.notifications.list)}
    aria-hidden={!embedded && hidden || undefined} inert={!embedded && hidden}
    className={cn(
      embedded ? "min-h-0 min-w-0 flex-1 overflow-y-auto [overflow-anchor:none] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        : cn(destination.notificationId ? "invisible lg:visible" : "visible", "col-start-1 row-start-1 min-h-0 min-w-0 overflow-y-auto [overflow-anchor:none] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"),
      !showWelcome && (embedded ? "px-2 pt-2 pb-6" : "px-2 pb-6 lg:border-r lg:border-border"),
    )}>
    {pending && <div role="status" aria-label={t(($) => $.notifications.loading)} className="space-y-4 px-3 py-4">
      <span className="sr-only">{t(($) => $.notifications.loading)}</span>
      {[0, 1, 2].map((key) => <div key={key} aria-hidden="true" className="space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-2/3" /></div>)}
    </div>}
    {error && <div className="px-3"><CollaborationQueryState error={error} retry={retry} /></div>}
    {showWelcome && <CollaborationWelcome view="notifications" embedded
      emptyMessage={t(($) => $.notifications.empty[destination.inboxFilter])}
      action={<AppLink href={accountPath({ view: "current" })} className={cn(buttonVariants(), "h-auto min-h-11 gap-2 whitespace-normal px-4")}>
        <Inbox aria-hidden="true" className="size-4" />{t(($) => $.welcome.openCurrent)}
      </AppLink>} />}
    {!showWelcome && !anchorRead && query.isSuccess && !query.hasNextPage && !query.hasPreviousPage && items.length === 0 && <p className="px-3 py-8 text-body text-muted-foreground">{destination.windowPosition ? t(($) => $.notifications.emptyWindow) : t(($) => $.notifications.empty[destination.inboxFilter])}</p>}
    {query.hasPreviousPage && <Button type="button" variant="ghost" className="my-2 h-auto min-h-8 w-full whitespace-normal pointer-coarse:min-h-11" disabled={query.isFetching}
      onClick={loadNewer}>{query.isFetchingPreviousPage ? t(($) => $.notifications.loading) : t(($) => $.notifications.loadNewer)}</Button>}
    <ul className="space-y-1">{items.map((item) => <NotificationRow key={item.id} scope={scope} item={item} query={query} destination={destination} onActionSettled={onActionSettled} />)}</ul>
    {query.hasNextPage && <Button type="button" variant="ghost" className="mt-4 h-auto min-h-8 w-full whitespace-normal pointer-coarse:min-h-11" disabled={query.isFetchingNextPage}
      onClick={() => void query.fetchNextPage()}>{query.isFetchingNextPage ? t(($) => $.notifications.loading) : destination.windowPosition ? t(($) => $.notifications.loadOlder) : t(($) => $.page.more)}</Button>}
  </section>;
}

function NotificationRow({ scope, item, query, destination, onActionSettled }: {
  scope: CollaborationScope; item: CollaborationNotification; query: NotificationsQuery; destination: NotificationDestination;
  onActionSettled: (row: HTMLElement | null) => void;
}) {
  const { t } = useT("collaboration");
  const locale = useLocale();
  const timeAgo = useTimeAgo();
  const notificationLabel = useCollaborationNotificationLabel();
  const rowLink = useRowLink();
  const update = useUpdateCollaborationNotification(scope);
  const root = useRef<HTMLLIElement>(null);
  const metadataId = useId();
  const confirmed = update.data?.id === item.id ? update.data : undefined;
  const unread = (confirmed ? confirmed.read_at : item.read_at) === null;
  const archived = (confirmed ? confirmed.archived_at : item.archived_at) !== null;
  const canOpen = item.can_open === true && item.kind !== "removed";
  const informationHandoffId = canOpen && (item.kind === "information_requested" || item.kind === "information_returned") ? item.information_handoff_id : undefined;
  const selected = destination.notificationId === item.id;
  const href = inboxPath({ source: "collaboration", inboxFilter: destination.inboxFilter, windowPosition: destination.windowPosition, notificationId: item.id,
    issueId: canOpen ? item.issue_id : null, informationHandoffId, runId: canOpen && !informationHandoffId ? item.run_id : null,
    commentId: canOpen && !informationHandoffId && item.source_kind === "comment" ? item.source_id : null, anchor: canOpen && !informationHandoffId && item.source_kind === "body" ? "description" : undefined });
  const date = new Date(item.created_at);
  async function change(action: "read" | "archive") {
    if (update.isPending) return;
    let rowStaysInView = true;
    try {
      const receipt = await update.mutateAsync({ id: item.id, action });
      rowStaysInView = destination.inboxFilter === "archived" ? receipt.archived_at !== null
        : receipt.archived_at === null && (destination.inboxFilter === "all" || receipt.read_at === null);
      // Prefix invalidation starts every view's refresh; join this list's read.
      await query.refetch({ cancelRefetch: false });
    } catch { /* The mutation keeps its own visible failure and explicit retry. */ }
    // A confirmed row can still be mounted while its filtered Query projection commits.
    onActionSettled(rowStaysInView ? root.current : null);
  }
  return <li ref={root} {...rowLink(href)} data-notification-id={item.id} data-unread={unread || undefined} data-selected={selected || undefined}
    className={`${selected ? "bg-accent" : "hover:bg-accent"} group/notification min-w-0 cursor-pointer rounded-md px-3 py-2 [overflow-wrap:anywhere]`}>
    <div className="flex min-w-0 items-start gap-2">
      <span aria-hidden="true" className={`${unread ? "bg-brand" : ""} mt-1.5 size-1.5 shrink-0 rounded-full`} />
      {unread && <span className="sr-only">{t(($) => $.notifications.unread)}</span>}
      <AppLink href={href} {...rowLinkInteractiveProps} aria-current={selected ? "true" : undefined} aria-describedby={metadataId}
        className={`${selected ? "font-semibold text-foreground" : unread ? "font-medium text-foreground" : "text-muted-foreground"} min-w-0 flex-1 rounded-sm text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11`}>
        {canOpen ? item.issue_title : t(($) => $.page.notificationUnavailable)}
      </AppLink>
    </div>
    <div className="mt-1 flex min-w-0 items-center gap-2 pl-3.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption text-muted-foreground">
        <p id={metadataId}>{item.is_mention ? t(($) => $.notifications.mention) : notificationLabel(item.kind)}</p>
        <time dateTime={item.created_at} title={date.toLocaleString(locale)} className="whitespace-nowrap tabular-nums">{Date.now() - date.getTime() < 7 * 86400_000 ? timeAgo(item.created_at) : date.toLocaleDateString(locale)}</time>
      </div>
      <div {...rowLinkInteractiveProps} className="flex shrink-0 gap-1 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover/notification:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/notification:opacity-100">
        {unread && <Button type="button" variant="ghost" size="icon-sm" aria-label={t(($) => $.page.read)} title={t(($) => $.page.read)}
          className="pointer-coarse:min-h-11 pointer-coarse:min-w-11" disabled={update.isPending} onClick={() => void change("read")}><Check aria-hidden="true" className="size-4" /></Button>}
        {!archived && <Button type="button" variant="ghost" size="icon-sm" aria-label={t(($) => $.page.archive)} title={t(($) => $.page.archive)}
          className="pointer-coarse:min-h-11 pointer-coarse:min-w-11" disabled={update.isPending} onClick={() => void change("archive")}><Archive aria-hidden="true" className="size-4" /></Button>}
      </div>
    </div>
    {informationHandoffId && item.information_preview && <p className="mt-2 line-clamp-3 pl-3.5 text-body text-foreground [overflow-wrap:anywhere]">{item.information_preview}</p>}
    {update.isPending && <p role="status" className="mt-2 text-caption text-muted-foreground">{update.variables.action === "read" ? t(($) => $.notifications.reading) : t(($) => $.notifications.archiving)}</p>}
    {update.error && <div role="alert" className="mt-2 space-y-2 text-caption">
      <p>{update.variables?.action === "archive" ? t(($) => $.notifications.archiveError) : t(($) => $.notifications.readError)}</p>
      <Button {...rowLinkInteractiveProps} type="button" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal pointer-coarse:min-h-11"
        onClick={(event) => { event.stopPropagation(); void change(update.variables?.action ?? "read"); }}>{update.variables?.action === "archive" ? t(($) => $.notifications.retryArchive) : t(($) => $.notifications.retryRead)}</Button>
    </div>}
  </li>;
}
