import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Clock3, History, MessageSquareText, Reply } from "lucide-react";
import { collaborationDeliveryRevision, collaborationInformationExchangeOptions, collaborationInformationHistoryHasDetails,
  collaborationInformationHistoryOptions, parseCollaborationCommentDraft, readCollaborationDeliveryRecords, subscribeCollaborationDelivery,
  useCollaborationPendingDrafts, type CollaborationComment, type CollaborationInformationExchange, type CollaborationInformationHistoryItem,
  type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import type { AccountDestination } from "@multica/core/paths";
import { Button } from "@multica/ui/components/ui/button";
import { useLocale, useT } from "../i18n";
import { RichContent } from "../rich-content";
import { CollaborationCommentComposer } from "./comment-composer";
import { CollaborationInformationReplies } from "./comment-list";
import { CollaborationInformationBlock } from "./information-block";
import { CollaborationInformationPanel } from "./information-panel";
import { CollaborationQueryState } from "./query-state";
import { useCollaborationLabels } from "./labels";
import type { CollaborationInformationActions } from "./workflow";

/** The workflow owns actions; the portal places their conversation in discussion. */
export function CollaborationInformationDiscussion({ scope, issue, destination, actions, target, comments, allCommentsLoaded, revealCommentId, navigationKey, onReady, onReveal, onPrepareResult }: {
  scope: CollaborationScope; issue: CollaborationIssue; destination: AccountDestination; actions: CollaborationInformationActions;
  target: HTMLElement | null; comments: CollaborationComment[]; allCommentsLoaded: boolean; revealCommentId?: string | null; navigationKey?: string | number;
  onReady: (element: HTMLElement | null) => void; onReveal?: () => void; onPrepareResult?: (comment: CollaborationComment) => void;
}) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const selected = useQuery(collaborationInformationExchangeOptions(client, scope, issue.id, destination.informationHandoffId, issue));
  const history = useInfiniteQuery(collaborationInformationHistoryOptions(client, scope, issue.id, issue));
  const exchange = selected.error ? undefined : selected.data;
  const [lastSelection, setLastSelection] = useState<string | undefined>(undefined);
  if (exchange && exchange.request?.handoff_id !== lastSelection) setLastSelection(exchange.request?.handoff_id);
  const requestId = exchange?.request?.handoff_id ?? (selected.isPending ? lastSelection : undefined);
  const items = history.error ? [] : history.data?.pages.flatMap(page => page.items) ?? [];
  useSyncExternalStore(subscribeCollaborationDelivery, collaborationDeliveryRevision, () => 0);
  const pending = useCollaborationPendingDrafts({ ...scope, issueId: issue.id });
  let draftIds: string[] = [];
  try {
    draftIds = readCollaborationDeliveryRecords({ server: scope.server, userId: scope.userId,
      context: { kind: "issue", issueId: issue.id, sourceWorkspaceId: issue.source_workspace.id } })
      .flatMap(record => record.kind === "form" && record.purpose === "comment" && record.informationRequestId &&
        (record.content.trim() || record.selectedAttachmentIds.length) ? [record.informationRequestId] : []);
  } catch { /* The composer exposes protected draft-storage failures. */ }
  const pendingIds = pending.comments.flatMap(draft => { const id = parseCollaborationCommentDraft(draft).information_request_id; return id ? [id] : []; });
  const discoveredIds = [...new Set([
    ...(requestId ? [requestId] : []), ...(issue.current_information_request ? [issue.current_information_request.id] : []), ...items.filter(item => item.kind === "information_request").map(item => item.handoff_id),
    ...comments.flatMap(comment => comment.information_request_id ? [comment.information_request_id] : []), ...draftIds, ...pendingIds,
  ])];
  const [knownIds, setKnownIds] = useState<string[]>([]);
  if (discoveredIds.some(id => !knownIds.includes(id))) setKnownIds([...new Set([...knownIds, ...discoveredIds])]);
  const ids = [...new Set([...discoveredIds, ...knownIds])];
  const intent = `${navigationKey ?? 0}:${destination.informationHandoffId ?? "current"}:${requestId ?? ""}`;
  const [selection, setSelection] = useState<{ intent: string; opened: Set<string> }>({ intent, opened: new Set(requestId ? [requestId] : []) });
  if (selection.intent !== intent) setSelection({ intent, opened: new Set([...selection.opened, ...(requestId ? [requestId] : [])]) });
  const [restoredDrafts, setRestoredDrafts] = useState<string[]>([]);
  const newlyRestored = [...draftIds, ...pendingIds].filter(id => !restoredDrafts.includes(id));
  if (newlyRestored.length) {
    setRestoredDrafts([...new Set([...restoredDrafts, ...newlyRestored])]);
    setSelection(current => ({ ...current, opened: new Set([...current.opened, ...newlyRestored]) }));
  }
  const [dismissed, setDismissed] = useState<string | null>(null);
  const latestComment = requestId ? comments.filter(comment => comment.information_request_id === requestId && comment.author?.user_id !== scope.userId && !comment.deleted_at).at(-1) : undefined;
  const latestReply = latestComment && (!exchange?.response || Date.parse(latestComment.created_at) > Date.parse(exchange.response.created_at)) ? latestComment : undefined;
  const noticeId = issue.current_information_request?.id ?? latestReply?.id ?? exchange?.response?.handoff_id ?? null;
  const activeId = issue.current_information_request?.id;
  const needsYou = Boolean(activeId && actions.returnInformation);
  const response = !activeId && !latestReply ? exchange?.response : null;
  const responder = response && exchange?.accounts.find(account => account.user_id === response.actor_user_id)?.name;
  const recipient = response && exchange?.accounts.find(account => account.user_id === response.to_user_id)?.name;
  const section = useRef<HTMLDivElement>(null);
  const observation = `${issue.collaboration_revision}:${issue.lifecycle_epoch}:${issue.information_workflow?.context_version ?? ""}`;
  const [settled, setSettled] = useState<Record<string, { observation: string; element: HTMLElement | null; open: boolean }>>({});
  const reportReady = useCallback((id: string, element: HTMLElement | null, open: boolean) => {
    setSettled(current => current[id]?.observation === observation && current[id]?.element === element && current[id]?.open === open
      ? current : { ...current, [id]: { observation, element, open } });
  }, [observation]);
  const revealRequestId = comments.find(comment => comment.id === revealCommentId)?.information_request_id;
  const selectedReady = requestId ? settled[requestId] : undefined;
  const revealReady = revealRequestId ? settled[revealRequestId] : undefined;
  const ready = !selected.isPending && !history.isPending;
  useEffect(() => {
    if (!ready || !target || requestId && selectedReady?.observation !== observation ||
      revealRequestId && (revealReady?.observation !== observation || !revealReady.open)) return;
    onReady(requestId ? selectedReady?.element ?? null : exchange?.state === "none" ? null : section.current);
  }, [ready, target, requestId, exchange?.state, observation, selectedReady, revealReady, revealRequestId, onReady]);
  function reveal() {
    onReveal?.();
    const id = activeId ?? requestId;
    if (id) setSelection(current => ({ ...current, opened: new Set(current.opened).add(id) }));
    if (!activeId) setDismissed(noticeId);
    requestAnimationFrame(() => {
      const element = id ? target?.querySelector<HTMLElement>(`[data-information-thread="${id}"]`) : section.current;
      element?.scrollIntoView?.({ block: "nearest" }); element?.focus({ preventScroll: true });
    });
  }
  const discussion = <div ref={section} className="min-w-0 space-y-3" aria-label={t(($) => $.information.threads.title)}>
    {history.error && <CollaborationQueryState error={history.error} retry={() => void history.refetch()} />}
    {history.isPending && <p role="status" className="text-caption text-muted-foreground">{t(($) => $.information.threads.loading)}</p>}
    {!requestId && (selected.error || exchange?.state !== "none") && <CollaborationInformationPanel scope={scope} issue={issue} destination={destination}
      handoffId={destination.informationHandoffId} actions={actions} />}
    {ids.map(id => <InformationThread key={id} scope={scope} issue={issue} requestId={id} actions={actions}
      item={items.find(item => item.handoff_id === id)} selected={id === requestId ? exchange : undefined}
      open={selection.opened.has(id)}
      onToggle={open => setSelection(current => { const opened = new Set(current.opened); if (open) opened.add(id); else opened.delete(id); return { ...current, opened }; })}
      comments={comments.filter(comment => comment.information_request_id === id)} allCommentsLoaded={allCommentsLoaded}
      restoreComposer={draftIds.includes(id) || pendingIds.includes(id)} revealCommentId={revealCommentId}
      navigationKey={navigationKey} onPrepareResult={onPrepareResult}
      onReady={reportReady} />)}
    {history.hasNextPage && <Button variant="outline" disabled={history.isFetching} onClick={() => void history.fetchNextPage()} className="pointer-coarse:min-h-11">{t(($) => $.information.threads.more)}</Button>}
  </div>;
  return <>
    {noticeId && (activeId || noticeId !== dismissed) && <div className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-surface-border px-4 py-2 @md/workflow:px-5 ${activeId ? "bg-warning/5" : ""}`}>
      {activeId ? <Clock3 aria-hidden className="size-4 shrink-0 text-warning-foreground" /> : <MessageSquareText aria-hidden className="size-4 shrink-0 text-brand" />}
      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-label [overflow-wrap:anywhere]">
        <span className="line-clamp-2 text-balance font-medium">{activeId && actions.returnBlocked ? t(($) => $.progress.cannotReturn)
          : needsYou ? t(($) => $.information.threads.needsYou)
          : activeId ? t(($) => $.information.threads.waiting, { name: issue.current_information_request!.recipient.name })
          : responder && recipient ? t(($) => $.information.threads.returnedBy, { responder, recipient }) : t(($) => $.information.panel.reply)}</span>
        <span className="line-clamp-2 min-w-0 flex-1 basis-44 text-muted-foreground">{issue.current_information_request?.note ?? latestReply?.content ?? response?.note}</span>
      </p>
      <Button type="button" variant="link" size="sm" className="h-auto min-h-8 shrink-0 px-0 text-label pointer-coarse:min-h-11" onClick={reveal}>
        {activeId ? t(($) => $.information.threads.view) : t(($) => $.information.threads.viewReply)}
      </Button>
    </div>}
    {target && createPortal(discussion, target)}
  </>;
}

function InformationThread({ scope, issue, requestId, item, selected, actions, open, onToggle, comments, allCommentsLoaded,
  restoreComposer, revealCommentId, navigationKey, onReady, onPrepareResult }: {
  scope: CollaborationScope; issue: CollaborationIssue; requestId: string; item?: CollaborationInformationHistoryItem;
  selected?: CollaborationInformationExchange; actions: CollaborationInformationActions; open: boolean; onToggle: (open: boolean) => void;
  comments: CollaborationComment[]; allCommentsLoaded: boolean; restoreComposer: boolean; revealCommentId?: string | null;
  navigationKey?: string | number; onReady: (id: string, element: HTMLElement | null, open: boolean) => void; onPrepareResult?: (comment: CollaborationComment) => void;
}) {
  const { t } = useT("collaboration");
  const locale = useLocale();
  const labels = useCollaborationLabels();
  const client = useQueryClient();
  const query = useQuery({ ...collaborationInformationExchangeOptions(client, scope, issue.id, requestId, issue), enabled: open && selected === undefined });
  const exchange = selected ?? (query.error ? undefined : query.data);
  const request = exchange?.request;
  const response = exchange?.response;
  const known = item && collaborationInformationHistoryHasDetails(item) && item.kind === "information_request" ? item : undefined;
  const question = request?.note ?? known?.note ?? "";
  const active = requestId === issue.current_information_request?.id;
  const [composerOpen, setComposerOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<CollaborationComment | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const intent = `${navigationKey ?? 0}:${revealCommentId ?? ""}`;
  const revealed = useRef<string | null>(null);
  useEffect(() => {
    if (comments.some(comment => comment.id === revealCommentId) && revealed.current !== intent) {
      revealed.current = intent; onToggle(true);
    }
  }, [comments, revealCommentId, intent, onToggle]);
  useEffect(() => {
    if (selected !== undefined || !query.isPending) onReady(requestId, root.current, open);
  }, [open, selected, query.isPending, query.error, exchange, requestId, onReady]);
  const name = (id: string | null | undefined) => exchange?.accounts.find(account => account.user_id === id)?.name.trim() || t(($) => $.detail.unknownAuthor);
  const status = active && actions.returnBlocked ? t(($) => $.progress.cannotReturn)
    : active ? actions.returnInformation ? t(($) => $.information.threads.needsYou)
    : t(($) => $.information.threads.waiting, { name: issue.current_information_request!.recipient.name })
    : (request?.resolution ?? known?.resolution) === "superseded" ? t(($) => $.information.threads.ended)
      : response || (request?.resolution ?? known?.resolution) === "returned" ? t(($) => $.information.threads.replied) : t(($) => $.information.threads.fallbackTopic);
  const bodyId = `information-body-${requestId}`;
  const reply = (comment?: CollaborationComment) => { setReplyTo(comment ?? null); setComposerOpen(true); onToggle(true); requestAnimationFrame(() => root.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus()); };
  return <section ref={root} id={`information-${requestId}`} data-information-thread={requestId} data-information-handoff-id={requestId} tabIndex={-1}
    className={`min-w-0 overflow-hidden rounded-lg border bg-background outline-none focus-visible:ring-2 focus-visible:ring-ring ${open ? "border-brand/30" : "border-surface-border"}`}>
    <button ref={toggle} type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(!open)}
      className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1 bg-muted/30 px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11">
      <MessageSquareText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 basis-40 text-body font-medium"><span className="line-clamp-2 [overflow-wrap:anywhere]">{question.trim() ? t(($) => $.information.threads.topic, { question }) : t(($) => $.information.threads.fallbackTopic)}</span></span>
      <span className={`rounded px-1.5 py-0.5 text-caption ${active && actions.returnInformation ? "bg-warning/10 text-foreground" : "bg-muted text-muted-foreground"}`}>{status}</span>
      {restoreComposer && <span className="text-caption text-brand">{t(($) => $.information.threads.restoredDraft)}</span>}
      <ChevronDown aria-hidden className={`size-4 shrink-0 text-muted-foreground ${open ? "rotate-180" : ""}`} />
    </button>
    <div id={bodyId} hidden={!open} className="min-w-0 space-y-4 p-4 [overflow-wrap:anywhere]">
      {selected === undefined && query.isPending && <p role="status" className="text-caption text-muted-foreground">{t(($) => $.information.panel.loading)}</p>}
      {query.error && !selected && <CollaborationQueryState error={query.error} retry={() => void query.refetch()} />}
      {exchange && exchange.state !== "available" && <p className="text-caption text-muted-foreground">{t(($) => $.information.panel.unavailable)}</p>}
      {request && <div className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-caption text-muted-foreground"><span className="font-medium text-foreground">{name(request.requester_user_id ?? request.actor_user_id)}</span><time dateTime={request.created_at}>{new Date(request.created_at).toLocaleString(locale)}</time><span>{t(($) => $.information.panel.question)}</span></div>
        <RichContent content={request.note} resourcePolicy="restricted" />
      </div>}
      {!request && comments.length > 0 && !query.isPending && <p className="text-caption text-muted-foreground">{t(($) => $.information.panel.questionUnavailable)}</p>}
      <CollaborationInformationReplies scope={scope} issue={issue} comments={comments} onReply={reply} onPrepareResult={onPrepareResult}
        response={response ? { id: response.handoff_id, createdAt: response.created_at, content: <div id={`information-${response.handoff_id}`} tabIndex={-1} className="space-y-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-caption text-muted-foreground"><span className="font-medium text-foreground">{name(response.actor_user_id)}</span><time dateTime={response.created_at}>{new Date(response.created_at).toLocaleString(locale)}</time><span>{t(($) => $.information.threads.formalReply)}</span></div>
          <RichContent content={response.note} resourcePolicy="restricted" />
        </div> } : undefined} />
      {!allCommentsLoaded && <p className="text-caption text-muted-foreground">{t(($) => $.information.threads.partial)}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {request && issue.capabilities.comment && <Button type="button" variant="link" size="sm" className="h-auto min-h-8 px-0 text-caption pointer-coarse:min-h-11" onClick={() => reply()}><Reply aria-hidden className="size-3.5" />{t(($) => $.information.threads.reply)}</Button>}
        <Button type="button" variant="link" size="sm" className="h-auto min-h-8 px-0 text-caption text-muted-foreground pointer-coarse:min-h-11" aria-expanded={flowOpen} onClick={() => setFlowOpen(!flowOpen)}><History aria-hidden className="size-3.5" />{t(($) => $.information.threads.history)}</Button>
        {active && actions.returnInformation && <Button type="button" variant="outline" size="sm" disabled={actions.disabled} className="ml-auto h-auto min-h-8 max-w-full whitespace-normal text-caption pointer-coarse:min-h-11" onClick={event => actions.returnInformation?.(event.currentTarget)}>{t(($) => $.information.threads.handBack, { name: issue.current_information_request!.requester.name })}</Button>}
      </div>
      {flowOpen && <div className="space-y-3 rounded-md bg-muted/30 p-3 text-caption">
        {request && <p><time dateTime={request.created_at}>{new Date(request.created_at).toLocaleString(locale)}</time> · {name(request.requester_user_id ?? request.actor_user_id)} → {name(request.to_user_id)} · {t(($) => $.information.panel.request)}</p>}
        {response && <p><time dateTime={response.created_at}>{new Date(response.created_at).toLocaleString(locale)}</time> · {name(response.actor_user_id)} → {name(response.to_user_id)} · {t(($) => $.information.threads.formalReply)}{response.restored_status && <> · {labels.status(response.restored_status)}</>}</p>}
        {request?.resolution === "superseded" && <p>{t(($) => $.information.panel.superseded)}</p>}
        {request?.block.state === "complete" && <CollaborationInformationBlock block={request.block} />}
      </div>}
      {(composerOpen || restoreComposer) && <div className="rounded-md border border-border p-3"><CollaborationCommentComposer scope={scope} issue={issue} informationRequestId={requestId} allowNewReplies={Boolean(request)}
        replyTo={replyTo} autoFocus={composerOpen} onCancelReply={() => setReplyTo(null)} onSent={() => setReplyTo(null)} /></div>}
    </div>
  </section>;
}
