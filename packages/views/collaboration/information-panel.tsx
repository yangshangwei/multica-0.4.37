import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText, Reply } from "lucide-react";
import { collaborationInformationExchangeOptions, type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import { accountPath, type AccountDestination } from "@multica/core/paths";
import { Button } from "@multica/ui/components/ui/button";
import { useLocale, useT } from "../i18n";
import { AppLink } from "../navigation";
import { RichContent } from "../rich-content";
import { CollaborationInformationBlock } from "./information-block";
import { CollaborationQueryState } from "./query-state";
import type { CollaborationInformationActions } from "./workflow";

export function CollaborationInformationPanel({ scope, issue, destination, handoffId, navigationKey = 0, actions, onReady }: {
  scope: CollaborationScope; issue: CollaborationIssue; destination: AccountDestination;
  handoffId?: string | null; navigationKey?: number; actions: CollaborationInformationActions;
  /** Null confirms the settled absence of a default card; it is never a focus target. */
  onReady?: (element: HTMLElement | null) => void;
}) {
  const { t } = useT("collaboration");
  const locale = useLocale();
  const client = useQueryClient();
  const root = useRef<HTMLElement>(null);
  const query = useQuery(collaborationInformationExchangeOptions(client, scope, issue.id, handoffId, issue));
  // A failed or denied refresh must never retain a private preview as current data.
  const exchange = query.error ? undefined : query.data;
  const ready = !query.isPending;
  useEffect(() => {
    if (ready) onReady?.(root.current);
  }, [ready, exchange, query.error, handoffId, navigationKey, onReady]);
  if (exchange?.state === "none" && !handoffId) return null;
  const request = exchange?.state === "available" ? exchange.request : null;
  const response = exchange?.state === "available" ? exchange.response : null;
  const active = request !== null && request?.handoff_id === issue.current_information_request?.id;
  const historical = Boolean(handoffId && !active);
  const name = (userId?: string | null) => exchange?.accounts.find(account => account.user_id === userId)?.name.trim() || t(($) => $.detail.unknownAuthor);
  const title = active && actions.returnInformation ? t(($) => $.information.panel.needsYou)
    : response ? t(($) => $.information.panel.reply) : request ? t(($) => $.information.panel.request) : t(($) => $.information.panel.title);
  const targetId = handoffId ?? exchange?.selected_handoff_id;
  return <section ref={root} id={targetId ? `information-${targetId}` : "information"} data-information-handoff-id={targetId ?? undefined} tabIndex={-1}
    aria-label={title} className="min-w-0 overflow-hidden rounded-lg border border-surface-border bg-background outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/60 bg-muted/30 px-4 py-3">
      <h3 className="flex min-w-0 items-center gap-2 text-title-sm font-semibold"><MessageSquareText aria-hidden="true" className="size-4 shrink-0" />{title}</h3>
      {historical && <span className="text-caption text-muted-foreground">{issue.current_information_request ? t(($) => $.information.panel.earlier) : t(($) => $.information.panel.selected)}</span>}
    </div>
    <div className="min-w-0 space-y-5 p-4 [overflow-wrap:anywhere]">
      {query.isPending && <p role="status" className="text-body text-muted-foreground">{t(($) => $.information.panel.loading)}</p>}
      {query.error && <CollaborationQueryState error={query.error} retry={() => void query.refetch()} />}
      {exchange && exchange.state !== "available" && <p className="text-body text-muted-foreground">{t(($) => $.information.panel.unavailable)}</p>}
      {request && <div className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-caption text-muted-foreground">
          <h4 className="font-medium text-foreground">{t(($) => $.information.panel.question)}</h4>
          <span>{name(request.requester_user_id ?? request.actor_user_id)}</span>
          <time dateTime={request.created_at}>{new Date(request.created_at).toLocaleString(locale)}</time>
        </div>
        <div className="min-w-0 max-w-[75ch]">{request.note.trim() ? <RichContent content={request.note} resourcePolicy="restricted" /> : <p className="text-body text-muted-foreground">{t(($) => $.information.history.noNote)}</p>}</div>
        {request.block.state === "complete" && <details className="min-w-0 space-y-3">
          <summary className="cursor-pointer rounded-sm py-2 text-caption text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">{t(($) => $.information.panel.replyDetails)}</summary>
          <CollaborationInformationBlock block={request.block} />
        </details>}
      </div>}
      {!request && response && <p className="text-caption text-muted-foreground">{t(($) => $.information.panel.questionUnavailable)}</p>}
      {response && <div className="min-w-0 space-y-2 border-t border-border/60 pt-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-caption text-muted-foreground">
          <h4 className="font-medium text-foreground">{t(($) => $.information.panel.answer)}</h4>
          <span>{name(response.actor_user_id)}</span>
          <time dateTime={response.created_at}>{new Date(response.created_at).toLocaleString(locale)}</time>
        </div>
        <div className="min-w-0 max-w-[75ch]">{response.note.trim() ? <RichContent content={response.note} resourcePolicy="restricted" /> : <p className="text-body text-muted-foreground">{t(($) => $.information.history.noNote)}</p>}</div>
      </div>}
      {request && !response && !active && <p className="text-caption text-muted-foreground">{request.resolution === "superseded" ? t(($) => $.information.panel.superseded) : t(($) => $.information.panel.responseUnavailable)}</p>}
    </div>
    {(request || response || historical) && <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/30 px-4 py-3">
      <p className="min-w-0 text-caption text-muted-foreground [overflow-wrap:anywhere]">{active && issue.current_information_request
        ? t(($) => $.information.panel.waiting, { name: issue.current_information_request.recipient.name })
        : t(($) => $.information.panel.handler, { name: issue.handler.name })}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {historical && <AppLink href={accountPath({ view: destination.view === "current" ? "current" : "participating", issueId: issue.id, informationHandoffId: issue.current_information_request?.id })}
          className="inline-flex min-h-8 items-center rounded-sm text-caption text-muted-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">{t(($) => $.information.panel.current)}</AppLink>}
        {active && actions.returnInformation ? <Button type="button" disabled={actions.disabled} className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 pointer-coarse:min-h-11"
          onClick={event => actions.returnInformation?.(event.currentTarget)}><Reply aria-hidden="true" className="size-4" />{t(($) => $.workflow.returnInformation)}</Button>
          : !issue.current_information_request && (request || response) && actions.requestInformation && <Button type="button" variant="outline" disabled={actions.disabled} className="h-auto min-h-8 max-w-full whitespace-normal py-1.5 pointer-coarse:min-h-11"
            onClick={event => actions.requestInformation?.(event.currentTarget)}>{t(($) => $.information.panel.askAgain)}</Button>}
      </div>
    </div>}
  </section>;
}
