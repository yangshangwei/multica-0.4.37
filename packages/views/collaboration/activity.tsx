import { useEffect, useId, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { collaborationActivityOptions, type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import type { AccountDestination } from "@multica/core/paths";
import { Button } from "@multica/ui/components/ui/button";
import { Skeleton } from "@multica/ui/components/ui/skeleton";
import { cn } from "@multica/ui/lib/utils";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, CalendarDays } from "lucide-react";
import { useLocale, useT } from "../i18n";
import { CollaborationActivityEvent } from "./activity-event";
import { ACTIVITY_FILTERS, groupActivityDays, selectActivityEntries, type ActivityFilter, type ActivityOrder } from "./activity-presentation";
import { CollaborationQueryState } from "./query-state";
import type { CollaborationPanelStatusChange } from "./panel-status";
import { CollaborationInformationHistory } from "./information-history";

export function CollaborationActivity({ scope, destination, issue, active = true, onStatusChange }: { scope: CollaborationScope; destination: AccountDestination; issue?: CollaborationIssue; active?: boolean; onStatusChange?: CollaborationPanelStatusChange }) {
  const { t } = useT("collaboration");
  const locale = useLocale();
  const id = useId();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [order, setOrder] = useState<ActivityOrder>("newest");
  const [historyAttention, setHistoryAttention] = useState(false);
  const client = useQueryClient();
  const query = useInfiniteQuery(collaborationActivityOptions(client, scope, destination.issueId!));
  useEffect(() => { onStatusChange?.({ attention: query.isError || historyAttention }); }, [onStatusChange, query.isError, historyAttention]);
  const loaded = query.data?.pages.flatMap((page) => page.items) ?? [];
  const items = selectActivityEntries(loaded, filter, order);
  const loadedCount = new Set(loaded.map(item => item.id)).size;
  const groups = groupActivityDays(items, locale);
  const SortIcon = order === "newest" ? ArrowDownWideNarrow : ArrowUpWideNarrow;
  const hasControls = loadedCount > 0 || query.hasNextPage;

  return <section aria-label={t(($) => $.activity.title)} className="@container/activity min-w-0 space-y-5">
    <h3 className="text-body font-semibold">{t(($) => $.activity.title)}</h3>
    {query.isPending && <div role="status" className="space-y-5"><span className="sr-only">{t(($) => $.page.loading)}</span>{[0, 1, 2].map(row => <div key={row} aria-hidden="true" className="flex items-start gap-3"><Skeleton className="size-6 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>}
    {query.error && <CollaborationQueryState error={query.error} retry={() => void query.refetch()} />}
    {hasControls && <div className="space-y-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div role="group" aria-label={t(($) => $.activity.filterLabel)} className="flex min-w-0 flex-wrap gap-1">{ACTIVITY_FILTERS.map(value => <Button key={value} variant="ghost" size="sm" aria-pressed={filter === value}
          className={cn("h-auto min-h-8 px-2.5 text-caption text-muted-foreground pointer-coarse:min-h-11", filter === value && "bg-surface-selected font-semibold text-foreground hover:bg-surface-selected hover:text-foreground")}
          onClick={() => setFilter(value)}>{t(($) => $.activity.filters[value])}</Button>)}</div>
        <Button variant="ghost" size="sm" aria-describedby={query.hasNextPage ? `${id}-coverage` : undefined} className="h-auto min-h-8 gap-1.5 px-2 text-caption text-muted-foreground pointer-coarse:min-h-11" onClick={() => setOrder(order === "newest" ? "oldest" : "newest")}>
          <SortIcon aria-hidden="true" className="size-3.5 shrink-0" />{t(($) => $.activity.order[order])}
        </Button>
      </div>
      <p role="status" className="text-caption text-muted-foreground">{query.hasNextPage ? t(($) => $.activity.loadedCount, { shown: items.length, loaded: loadedCount }) : t(($) => $.activity.recordCount, { count: items.length })}</p>
      {query.hasNextPage && <p id={`${id}-coverage`} className="text-caption text-muted-foreground">{t(($) => $.activity.partialHistory)}</p>}
    </div>}
    {query.isSuccess && loadedCount === 0 && !query.hasNextPage && <p className="text-body text-muted-foreground">{t(($) => $.activity.empty)}</p>}
    {query.isSuccess && items.length === 0 && hasControls && <div className="space-y-2 py-3">
      <p className="text-body text-muted-foreground">{t(($) => query.hasNextPage ? $.activity.noLoadedMatches : $.activity.noMatches)}</p>
      {filter !== "all" && <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => setFilter("all")}>{t(($) => $.activity.clearFilter)}</Button>}
    </div>}
    <div className="space-y-7">{groups.map(group => <section key={group.key} aria-labelledby={`${id}-${group.key}`}>
      <h4 id={`${id}-${group.key}`} className="mb-4 flex items-center gap-2 text-caption font-medium"><CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />{group.label ?? t(($) => $.activity.unknownDate)}</h4>
      <ol aria-labelledby={`${id}-${group.key}`}>{group.events.map(({ entry, time, fullTime }) => <CollaborationActivityEvent key={entry.id} item={entry} time={time} fullTime={fullTime} destination={destination} />)}</ol>
    </section>)}</div>
    {query.hasNextPage && <Button variant="outline" className="pointer-coarse:min-h-11" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{t(($) => $.page.more)}</Button>}
    <CollaborationInformationHistory scope={scope} issueId={destination.issueId!} issue={issue} active={active} onAttentionChange={setHistoryAttention} />
  </section>;
}
