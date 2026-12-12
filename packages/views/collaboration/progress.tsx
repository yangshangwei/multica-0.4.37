import type { CollaborationIssue, deriveCollaborationDetailState } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { cn } from "@multica/ui/lib/utils";
import {
  ArrowDown, Check, CircleCheckBig, CirclePause, ClipboardCheck, History,
  MessageSquareText, PencilLine, RotateCcw, Send, Wrench, X, type LucideIcon,
} from "lucide-react";
import { useLocale, useT } from "../i18n";

type Milestone = {
  label: string;
  detail?: string;
  icon: LucideIcon;
  status: "done" | "current" | "blocked" | "upcoming" | "cancelled";
};

export function CollaborationProgress({ issue, state, onViewActivity, onViewDelivery }: {
  issue: CollaborationIssue;
  state: ReturnType<typeof deriveCollaborationDetailState>;
  onViewActivity: (opener: HTMLElement) => void;
  onViewDelivery?: () => void;
}) {
  const { t } = useT("collaboration");
  const locale = useLocale();
  const { stage, currentSubmission, latestSubmission, revisionReason } = state;
  const request = stage === "waiting_information" && !state.informationReturnBlocked ? issue.current_information_request : null;
  const block = request?.block;
  const accepted = stage === "completed" && latestSubmission?.decision?.kind === "accepted";
  const submission = accepted ? latestSubmission : currentSubmission;
  const blocked = issue.status_category === "blocked";
  const closed = stage === "completed" || stage === "cancelled";
  const self = issue.creator.user_id.toLowerCase() === issue.handler.user_id.toLowerCase();
  const steps: Milestone[] = [
    { label: t(($) => $.progress.opened), detail: issue.creator.name, icon: Check, status: "done" },
  ];

  // Only an actual submission can put delivery behind us. The current handler
  // may already be the reviewer or the recipient of a nested information request.
  if (submission) {
    steps.push({ label: t(($) => $.progress.submitted), detail: submission.author?.name ?? t(($) => $.detail.unknownAuthor), icon: Check, status: "done" });
  }
  if (closed) {
    if (stage === "cancelled") steps.push({ label: t(($) => $.delivery.stages.cancelled), icon: X, status: "cancelled" });
    else steps.push({ label: accepted ? t(($) => $.delivery.decisions.accepted) : t(($) => $.delivery.stages.completed),
      detail: accepted ? latestSubmission.decision?.actor?.name : undefined, icon: CircleCheckBig, status: "done" });
  } else {
    if (stage === "waiting_information") {
      steps.push(request
        ? { label: t(($) => $.delivery.stages.waiting_information), detail: request.recipient.name, icon: MessageSquareText, status: "blocked" }
        : { label: issue.information_workflow?.managed === true ? t(($) => $.information.repair.title) : t(($) => $.progress.cannotReturn),
          detail: issue.handler.name, icon: Wrench, status: "blocked" });
    } else if (stage === "working") {
      const unstarted = ["backlog", "todo"].includes(issue.status_category);
      const label = blocked ? t(($) => $.statuses.blocked) : revisionReason ? t(($) => $.progress.revising)
        : unstarted ? t(($) => $.statuses.todo) : t(($) => $.statuses.in_progress);
      steps.push({ label, detail: issue.handler.name, icon: blocked ? CirclePause : revisionReason ? RotateCcw : PencilLine,
        status: blocked ? "blocked" : "current" });
    }
    if (request) {
      steps.push({ label: t(($) => $.progress.backTo), detail: request.requester.name, icon: RotateCcw, status: "upcoming" });
    }
    if (!submission && stage !== "legacy_review") {
      const ownResult = self && stage === "working";
      steps.push({ label: ownResult ? t(($) => $.delivery.selfComplete) : revisionReason ? t(($) => $.progress.resubmit) : t(($) => $.delivery.submit),
        detail: t(($) => $.progress.evidence), icon: Send, status: "upcoming" });
    }
    if (stage !== "working" || !self) {
      const legacy = stage === "legacy_review";
      steps.push({ label: legacy ? t(($) => $.progress.checkRecord) : t(($) => $.progress.accept),
        detail: legacy ? issue.handler.name : issue.creator.name, icon: ClipboardCheck,
        status: legacy ? "blocked" : stage === "pending_acceptance" ? "current" : "upcoming" });
    }
  }

  const status = closed ? null : stage === "pending_acceptance" ? t(($) => $.delivery.stages.pending_acceptance)
    : stage === "legacy_review" ? t(($) => $.progress.incomplete)
    : submission ? t(($) => $.progress.submitted) : issue.delivery === undefined ? t(($) => $.progress.unknown)
      : revisionReason ? t(($) => $.delivery.decisions.returned) : t(($) => $.progress.awaitingDelivery);
  return <div className="@container/progress min-w-0 px-4 py-3 @md/collaboration-detail:px-5">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-title-sm font-semibold">{t(($) => $.progress.title)}</h3>
        {status && <span className={cn("rounded-md px-2 py-0.5 text-caption font-medium",
          revisionReason || stage === "legacy_review" ? "bg-warning/10 text-warning-foreground" : "bg-muted text-muted-foreground")}>{status}</span>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
        {latestSubmission && onViewDelivery && <Button variant="link" size="sm" onClick={onViewDelivery} className="px-1 text-caption pointer-coarse:min-h-11">
          <ArrowDown aria-hidden className="size-3.5" />{submission ? t(($) => $.progress.view) : t(($) => $.progress.previous)}
        </Button>}
        <Button variant="ghost" size="sm" aria-haspopup="dialog" onClick={event => onViewActivity(event.currentTarget)}
          className="px-1 text-caption text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
          <History aria-hidden className="size-3.5" />{t(($) => $.progress.history)}
        </Button>
      </div>
    </div>
    <ol aria-label={t(($) => $.progress.title)} className="my-3 flex min-w-0 flex-col @lg/progress:flex-row">
      {steps.map(({ label, detail, icon: Icon, status }, index) => {
        const active = status === "current" || status === "blocked";
        return <li key={index} aria-current={active ? "step" : undefined}
          className="relative flex min-w-0 items-start gap-3 pb-3 last:pb-0 @lg/progress:flex-1 @lg/progress:flex-col @lg/progress:items-center @lg/progress:gap-2 @lg/progress:pb-0 @lg/progress:text-center">
          {index < steps.length - 1 && <span aria-hidden className={cn(
            "absolute top-8 bottom-1 left-3.5 border-l @lg/progress:top-3.5 @lg/progress:right-[calc(-50%+1.25rem)] @lg/progress:bottom-auto @lg/progress:left-[calc(50%+1.25rem)] @lg/progress:border-t @lg/progress:border-l-0",
            status === "done" ? "border-success/50" : "border-dashed border-muted-foreground/40",
          )} />}
          <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-full",
            status === "done" && "bg-success/10 text-success-foreground",
            status === "current" && "bg-brand text-brand-foreground ring-4 ring-brand/10",
            status === "blocked" && "bg-warning/15 text-warning-foreground ring-4 ring-warning/10",
            (status === "upcoming" || status === "cancelled") && "border border-surface-border bg-muted/50 text-muted-foreground",
          )}><Icon className="size-4" /></span>
          <div className="flex min-h-7 min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 [overflow-wrap:anywhere] @lg/progress:flex-col @lg/progress:px-2">
            <span className={cn("text-label font-medium", status === "current" && "font-semibold text-brand",
              status === "blocked" && "font-semibold text-warning-foreground", status === "upcoming" && "text-muted-foreground")}>
              {label}
            </span>
            {detail && <span title={detail} className={cn("line-clamp-2 min-w-0 max-w-full text-caption", active ? "font-medium text-foreground" : "text-muted-foreground")}>{detail}</span>}
          </div>
        </li>;
      })}
    </ol>
    {revisionReason && <div className="flex min-w-0 items-start gap-2 py-1 text-label">
      <RotateCcw aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning-foreground" />
      <span className="shrink-0 font-medium">{t(($) => $.delivery.revisionReason)}</span>
      <span className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">{revisionReason}</span>
    </div>}
    {block?.state === "complete" && <dl className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 py-1 text-label [&_dt]:shrink-0 [&_dt]:font-medium">
      <div className="flex min-w-0 flex-1 basis-56 gap-2"><dt>{t(($) => $.information.metadata.condition)}</dt>
        <dd className="line-clamp-2 [overflow-wrap:anywhere]">{block.unblock_condition}</dd></div>
      <div className="flex flex-wrap gap-x-2"><dt>{t(($) => $.information.metadata.estimate)}</dt>
        <dd><time dateTime={block.estimated_resolution_at}>{new Date(block.estimated_resolution_at).toLocaleString(locale)}</time></dd></div>
    </dl>}
  </div>;
}
