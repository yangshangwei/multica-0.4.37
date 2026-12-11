"use client";
import { PageGuideEntry } from "../help/page-guide-entry";
import { useEffect, useRef, useState } from "react";
import { Plus, UsersRound, X } from "lucide-react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { collaborationWorkbenchOptions, useCollaborationScope } from "@multica/core/collaboration";
import { useCollaborationRealtime } from "@multica/core/realtime";
import { accountPath, accountRouteKey, type AccountDestination, type AccountWorkbenchDestination } from "@multica/core/paths";
import { Button, buttonVariants } from "@multica/ui/components/ui/button";
import { Input } from "@multica/ui/components/ui/input";
import { AppLink } from "../navigation";
import { useT } from "../i18n";
import { useCollaborationLabels } from "./labels";
import { CollaborationQueryState } from "./query-state";
import { CollaborationDetail } from "./collaboration-detail";
import { CollaborationSelectionHost } from "./collaboration-selection-host";
import { CollaborationNotifications } from "./notifications";
import { CollaborationNotificationsPage } from "./notifications-page";
import { UnifiedInboxPage } from "../inbox/unified-inbox-page";
import { CollaborationCreationEntry } from "./creation-form";
import { CollaborationWelcome } from "./collaboration-welcome";
import { recoverFocus } from "./focus";
import { cn } from "@multica/ui/lib/utils";
import { useRestoredScrollRef, useRestoredViewState, useViewStateWriter } from "../platform";
import { AdminCollaborationPage, AdminCollaborationEntry } from "../admin/collaboration/collaboration-page";
import adminStyles from "../admin/admin-visual.module.css";

/** Account identity owns every query; selected detail is independent of list membership. */
export function AccountWorkbenchPage({ destination, administrationHref, navigationInSidebar = false }: { destination: AccountDestination; administrationHref?: string; navigationInSidebar?: boolean }) {
  return destination.view === "inbox" ? <UnifiedInboxPage destination={destination} />
    : destination.view === "notifications" ? <CollaborationNotificationsPage destination={destination} />
    : destination.administration ? <AccountAdministrationPage issueId={destination.issueId} />
    : <CollaborationWorkbenchPage destination={destination} administrationHref={administrationHref} navigationInSidebar={navigationInSidebar} />;
}

function AccountAdministrationPage({ issueId }: { issueId: string | null }) {
  const { t } = useT("collaboration");
  const scroll = useRestoredScrollRef("account-administration");
  return <main ref={scroll} data-tab-scroll-root="account-administration" className={`${adminStyles.theme} h-full min-h-0 min-w-0 space-y-6 overflow-y-auto p-4 text-foreground sm:p-6`}>
    <AppLink href={accountPath()} className="inline-flex min-h-11 items-center text-body underline underline-offset-4">{t(($) => $.page.title)}</AppLink>
    <AdminCollaborationPage issueId={issueId} hrefForIssue={(id) => accountPath({ administration: true, issueId: id })} />
  </main>;
}

function CollaborationWorkbenchPage({ destination, administrationHref, navigationInSidebar }: { destination: AccountWorkbenchDestination; administrationHref?: string; navigationInSidebar: boolean }) {
  const { t } = useT("collaboration");
  const scope = useCollaborationScope();
  useCollaborationRealtime(scope, destination.issueId);
  return <main className="relative flex h-full min-h-0 min-w-0 flex-col bg-background text-foreground">
    <header className="flex shrink-0 flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 md:gap-y-3 md:px-6 md:py-4">
      <div className="flex min-w-0 items-center gap-2"><h1 className="text-title font-semibold">{navigationInSidebar ? destination.view === "current" ? t(($) => $.page.current) : t(($) => $.page.participating) : t(($) => $.page.title)}</h1>
        <PageGuideEntry context={{ id: "collaboration", variant: destination.view }} />
      </div>
      {!navigationInSidebar && <nav aria-label={t(($) => $.page.title)} className="flex w-full min-w-0 flex-wrap gap-2 text-body md:w-auto">
        {(["current", "participating"] as const).map((view) => <AppLink key={view} href={accountPath({ ...destination, view })}
          aria-current={destination.view === view ? "page" : undefined}
          className="inline-flex items-center rounded-md px-3 py-2 text-muted-foreground hover:bg-accent hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
          {view === "current" ? t(($) => $.page.current) : t(($) => $.page.participating)}
        </AppLink>)}
      </nav>}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 md:gap-x-8 [&>button]:h-auto [&>button]:min-h-8 [&>button]:whitespace-normal pointer-coarse:[&>button]:min-h-11">
        {!navigationInSidebar && <CollaborationCreationEntry key={`create:${scope.apiScope}:${scope.userId}`} scope={scope} />}
        {administrationHref && <AdminCollaborationEntry href={administrationHref} />}
        {!navigationInSidebar && <CollaborationNotifications key={`${scope.apiScope}:${scope.userId}`} scope={scope} />}
      </div>
      <p className="w-full text-caption text-muted-foreground">{t(($) => $.beta.description)}</p>
    </header>
    <CollaborationSelectionHost scope={scope} issueId={destination.issueId}>
      <WorkbenchBody key={`${scope.apiScope}:${scope.userId}:${accountRouteKey(accountPath(destination))}`} scope={scope} destination={destination} />
    </CollaborationSelectionHost>
  </main>;
}

function WorkbenchBody({ scope, destination }: { scope: ReturnType<typeof useCollaborationScope>; destination: AccountWorkbenchDestination }) {
  const { t } = useT("collaboration");
  const labels = useCollaborationLabels();
  const client = useQueryClient();
  const list = useInfiniteQuery({ ...collaborationWorkbenchOptions(client, scope, destination.view), enabled: scope.userId !== "" });
  const savedSearch = useRestoredViewState("account-search");
  const savedSort = useRestoredViewState("account-sort");
  const [search, setSearch] = useState(savedSearch ?? "");
  const searchInput = useRef<HTMLInputElement>(null);
  const welcomeAction = useRef<HTMLElement>(null);
  const [creationOpen, setCreationOpen] = useState(false);
  const [sort, setSort] = useState(savedSort === "title" ? "title" : "updated");
  const writeView = useViewStateWriter();
  const restoreList = useRestoredScrollRef("account-list");
  const restoreDetail = useRestoredScrollRef("account-detail");
  const listRoot = useRef<HTMLDivElement>(null);
  const listRestored = useRef(false);
  useEffect(() => {
    if (!list.data || listRestored.current) return;
    restoreList(listRoot.current);
    listRestored.current = true;
  }, [list.data, restoreList]);
  const rows = [...new Map((list.data?.pages.flatMap((page) => page.items) ?? []).map((item) => [item.id, item])).values()];
  const searchTerm = search.trim().toLocaleLowerCase();
  const visible = rows.filter((item) => `${item.title} ${item.handler.name} ${item.source_workspace.name}`.toLocaleLowerCase().includes(searchTerm))
    .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : b.updated_at.localeCompare(a.updated_at));
  const total = list.data?.pages[0]?.total;
  const selectedOutside = list.isSuccess && !list.hasNextPage && destination.issueId !== null && !rows.some((item) => item.id === destination.issueId);
  const showWelcome = list.isSuccess && !list.hasNextPage && rows.length === 0 && total === 0 && destination.issueId === null && searchTerm === "";
  return <>
    {destination.view === "participating" && <CollaborationCreationEntry scope={scope} hideTrigger open={creationOpen} onOpenChange={setCreationOpen}
      returnFocus={welcomeAction} onDismiss={() => recoverFocus(() => welcomeAction.current, () => searchInput.current)} />}
    {showWelcome ? <CollaborationWelcome view={destination.view}
    emptyMessage={destination.view === "current" ? t(($) => $.page.emptyCurrent) : t(($) => $.page.emptyParticipating)}
    action={destination.view === "current"
      ? <AppLink ref={(node) => { welcomeAction.current = node; }} href={accountPath({ view: "participating" })} className={cn(buttonVariants(), "h-auto min-h-11 gap-2 whitespace-normal px-4")}>
        <UsersRound aria-hidden="true" className="size-4" />{t(($) => $.page.openParticipating)}
      </AppLink>
      : <Button ref={(node) => { welcomeAction.current = node; }} type="button" className="h-auto min-h-11 gap-2 whitespace-normal px-4" onClick={() => setCreationOpen(true)}><Plus aria-hidden="true" className="size-4" />{t(($) => $.creation.entry)}</Button>} />
    : <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
    <section aria-label={t(($) => $.page.list)} className={`${destination.issueId ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-col border-r border-border`}>
      <div className="space-y-3 px-4 pb-4">
        <div className="flex min-w-0 items-center gap-2">
          <Input ref={searchInput} aria-label={t(($) => $.page.search)} placeholder={t(($) => $.page.search)} value={search} onChange={(event) => { setSearch(event.target.value); writeView("account-search", event.target.value); }} className="min-w-0 pointer-coarse:min-h-11" />
          {search !== "" && <Button type="button" size="icon" variant="ghost" aria-label={t(($) => $.page.clearSearch)} title={t(($) => $.page.clearSearch)}
            className="shrink-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11" onClick={() => { setSearch(""); writeView("account-search", ""); searchInput.current?.focus(); recoverFocus(() => searchInput.current, () => welcomeAction.current); }}><X aria-hidden="true" /></Button>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
          <div role="status" className="min-w-0 space-y-1 tabular-nums">
            {total !== undefined && <p>{list.hasNextPage || rows.length !== total
              ? t(($) => $.page.loadedCount, { loaded: rows.length, total }) : t(($) => $.page.count, { count: total })}</p>}
            {total !== undefined && searchTerm !== "" && <p>{t(($) => $.page.matchCount, { count: visible.length })}</p>}
          </div>
          <select aria-label={t(($) => $.page.sort)} value={sort} onChange={(event) => { setSort(event.target.value); writeView("account-sort", event.target.value); }} className="min-h-8 max-w-full rounded-md border border-input bg-background px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
            <option value="updated">{t(($) => $.page.updated)}</option><option value="title">{t(($) => $.page.titleSort)}</option>
          </select>
        </div>
        {searchTerm !== "" && list.hasNextPage && <p className="text-caption text-muted-foreground">{t(($) => $.page.partialSearch)}</p>}
      </div>
      <div ref={listRoot} data-tab-scroll-root="account-list" className="min-h-0 overflow-y-auto px-2 pb-6">
        {list.isPending && <p role="status" className="px-2 py-6 text-body text-muted-foreground">{t(($) => $.page.loading)}</p>}
        {list.error && <CollaborationQueryState error={list.error} retry={() => void list.refetch()} />}
        {list.isSuccess && !list.hasNextPage && rows.length === 0 && <div className="space-y-2 px-2 py-8 text-body text-muted-foreground">
          <p>{destination.view === "current" ? t(($) => $.page.emptyCurrent) : t(($) => $.page.emptyParticipating)}</p>
          {destination.view === "current" && <AppLink href={accountPath({ ...destination, view: "participating" })}
            className="inline-flex min-h-11 items-center rounded-md text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t(($) => $.page.openParticipating)}</AppLink>}
        </div>}
        {list.isSuccess && rows.length > 0 && visible.length === 0 && <p className="px-2 py-6 text-body text-muted-foreground">{t(($) => $.page.noMatches)}</p>}
        <ul className="space-y-1">{visible.map((item) => <li key={item.id}>
          <AppLink href={accountPath({ view: destination.view, issueId: item.id })} aria-current={item.id === destination.issueId ? "true" : undefined}
            className="block min-w-0 space-y-1 rounded-md px-3 py-2 hover:bg-accent aria-[current=true]:bg-accent aria-[current=true]:font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="block text-body [overflow-wrap:anywhere]">{item.title}</span>
            <span className="flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 text-caption text-muted-foreground [overflow-wrap:anywhere]">
              <span>{item.source_workspace.name}</span>
              <span>{labels.status(item.status)}</span>
              <span>{item.handler.name}{item.handler.external === true && <span> · {t(($) => $.detail.external)}</span>}</span>
            </span>
          </AppLink>
        </li>)}</ul>
        {list.hasNextPage && <Button variant="ghost" className="mt-4 h-auto min-h-8 w-full whitespace-normal pointer-coarse:min-h-11" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? t(($) => $.page.loading) : t(($) => $.page.more)}</Button>}
      </div>
    </section>
    {/* This root restores an explicit offset; late query banners must not re-anchor it. */}
    <section ref={restoreDetail} data-tab-scroll-root="account-detail" aria-label={t(($) => $.detail.title)} className={`${destination.issueId ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col overflow-y-auto [overflow-anchor:none] px-4 pb-10 md:px-8`}>
      {destination.issueId ? <>
        <AppLink className="mb-4 inline-flex min-h-11 items-center self-start text-body text-muted-foreground hover:text-foreground md:hidden" href={accountPath({ view: destination.view })}>{t(($) => $.page.back)}</AppLink>
        {selectedOutside && <div className="mb-6 space-y-2 text-caption text-muted-foreground"><p role="status">{t(($) => $.page.filteredOut)}</p>{destination.view === "current" && <AppLink className="underline underline-offset-4" href={accountPath({ ...destination, view: "participating" })}>{t(($) => $.page.openParticipating)}</AppLink>}</div>}
        <CollaborationDetail key={`${scope.apiScope}:${scope.userId}:${destination.issueId}`} scope={scope} destination={destination} />
      </> : <p className="m-auto max-w-prose py-16 text-body text-muted-foreground">{t(($) => $.page.select)}</p>}
    </section>
  </div>}
  </>;
}
