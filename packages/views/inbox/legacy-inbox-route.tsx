"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, getApi } from "@multica/core/api";
import { useAuthStore } from "@multica/core/auth";
import { inboxPath, parseAccountPath, useWorkspaceSlug, type InboxFilter } from "@multica/core/paths";
import { workspaceListOptions } from "@multica/core/workspace/queries";
import { archivedInboxListOptions, deduplicateArchivedInboxItems, deduplicateInboxItems, deduplicateSnoozedInboxItems, inboxGroupKey, inboxListOptions, snoozedInboxListOptions } from "@multica/core/inbox/queries";
import { issueDetailOptions } from "@multica/core/issues/queries";
import { isIssueUuid } from "@multica/core/issues/canonical-id";
import { Button } from "@multica/ui/components/ui/button";
import { AppLink, currentPath, useNavigation } from "../navigation";
import { useT } from "../i18n";

export function InvalidInboxDestination({ retry }: { retry?: () => void }) {
  const { t } = useT("inbox");
  return <main className="space-y-4 p-6" role="alert">
    <p>{t(($) => $.unified.invalid)}</p>
    {retry && <Button variant="outline" onClick={retry}>{t(($) => $.unified.retry)}</Button>}
    <AppLink className="block underline underline-offset-4" href={inboxPath()}>{t(($) => $.unified.open)}</AppLink>
  </main>;
}

/** Boundary-only compatibility: resolve the original workspace before one replace. */
export function LegacyInboxRoute() {
  const navigation = useNavigation();
  const routeKey = `${navigation.viewInstanceKey ?? ""}:${navigation.navigationKey ?? 0}:${currentPath(navigation)}`;
  const api = getApi();
  const session = api.getSessionScope();
  const userId = useAuthStore.getState().user?.id;
  const attempt = useRef({ key: routeKey, value: navigation.getNavigationAttemptKey?.(), api, session, userId });
  if (attempt.current.key !== routeKey) attempt.current = { key: routeKey, value: navigation.getNavigationAttemptKey?.(), api, session, userId };
  const slug = useWorkspaceSlug();
  const workspaces = useQuery(workspaceListOptions());
  const workspace = workspaces.data?.find((item) => item.slug === slug);
  const { t } = useT("inbox");
  if (workspaces.isError || (workspaces.isSuccess && !workspace)) return <InvalidInboxDestination retry={() => { void workspaces.refetch(); }} />;
  return workspace ? <ResolvedLegacyInboxRoute key={`${workspace.id}:${routeKey}`} workspaceId={workspace.id}
    isCommitAllowed={() => navigation.getNavigationAttemptKey?.() === attempt.current.value &&
      getApi() === attempt.current.api && getApi().getSessionScope() === attempt.current.session &&
      useAuthStore.getState().user?.id === attempt.current.userId} />
    : <p role="status" className="p-6">{t(($) => $.unified.resolving)}</p>;
}

function ResolvedLegacyInboxRoute({ workspaceId, isCommitAllowed }: { workspaceId: string; isCommitAllowed: () => boolean }) {
  const navigation = useNavigation();
  const { searchParams, hash, replace } = navigation;
  const { t } = useT("inbox");
  const rawItem = searchParams.get("item");
  const rawTarget = searchParams.get("issue") ?? rawItem ?? "";
  const rawView = searchParams.get("view");
  const filter: InboxFilter = rawView === "archived" || rawView === "snoozed" || rawView === "unread" ? rawView : "all";
  const active = useQuery({ ...inboxListOptions(workspaceId), enabled: !!rawTarget && filter !== "archived" && filter !== "snoozed" });
  const archived = useQuery({ ...archivedInboxListOptions(workspaceId), enabled: !!rawTarget && filter === "archived" });
  const snoozed = useQuery({ ...snoozedInboxListOptions(workspaceId), enabled: !!rawTarget && filter === "snoozed" });
  const rows = filter === "archived" ? archived : filter === "snoozed" ? snoozed : active;
  const deduplicate = filter === "archived" ? deduplicateArchivedInboxItems : filter === "snoozed" ? deduplicateSnoozedInboxItems : deduplicateInboxItems;
  const originalRow = rows.data?.find((item) => item.id === rawTarget);
  const row = deduplicate(rows.data ?? []).find((item) => item.issue_id === rawTarget || item.id === rawTarget || (originalRow && inboxGroupKey(item) === inboxGroupKey(originalRow)));
  const issue = useQuery({ ...issueDetailOptions(workspaceId, rawTarget), enabled: !!rawTarget && rows.isSuccess && !row, retry: false });
  const validQuery = [...searchParams.keys()].every((key) => ["issue", "item", "view", "filter"].includes(key) && searchParams.getAll(key).length === 1)
    && (rawItem === null || isIssueUuid(rawItem))
    && (!rawView || ["inbox", "all", "unread", "archived", "snoozed"].includes(rawView));
  const missingItem = issue.error instanceof ApiError && issue.error.status === 404 && isIssueUuid(rawTarget);
  const ready = !rawTarget || !!row || issue.isSuccess || missingItem;
  let target: string | null = null;
  if (ready && validQuery) {
    const fresh = !rawTarget && !rawView && !hash;
    try {
      const path = fresh ? inboxPath({ workspaceId }) : inboxPath({
        source: "workspace", workspaceId, inboxFilter: filter,
        issueId: row?.issue_id ?? issue.data?.id ?? (rawItem && rawTarget !== rawItem && isIssueUuid(rawTarget) ? rawTarget : null),
        itemId: rawItem ?? row?.id ?? (isIssueUuid(rawTarget) && !issue.data ? rawTarget : null),
      });
      if (parseAccountPath(path + hash)) target = path + hash;
    } catch {
      // Malformed old links remain recoverable instead of selecting a new item.
    }
  }
  const replaced = useRef(false);
  useEffect(() => {
    if (target && !replaced.current && isCommitAllowed()) {
      replaced.current = true;
      replace(target);
    }
  }, [target, replace, isCommitAllowed]);
  if (!validQuery || rows.isError || (ready && !target) || (issue.isError && !missingItem)) return <InvalidInboxDestination retry={() => {
    if (rawTarget) { void rows.refetch(); if (!row) void issue.refetch(); }
  }} />;
  return <p role="status" className="p-6">{t(($) => $.unified.resolving)}</p>;
}
