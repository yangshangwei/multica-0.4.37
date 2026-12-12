"use client";

import { ArrowLeft, ChevronRight, Maximize2, Minimize2, PencilLine, Sparkles, X } from "lucide-react";
import type { CreateMode } from "@multica/core/issues/stores/create-mode-store";
import { DialogTitle } from "@multica/ui/components/ui/dialog";
import { cn } from "@multica/ui/lib/utils";
import { useT } from "../i18n";

interface IssueCreateHeaderProps {
  workspaceName?: string;
  mode: CreateMode;
  onSwitch?: () => void;
  onBack?: () => void;
  uploading: boolean;
  submitting: boolean;
  isExpanded: boolean;
  setIsExpanded: (expanded: boolean) => void;
  onClose: () => void;
}

const windowControl = "flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:size-11 pointer-coarse:size-11";

export function IssueCreateHeader({
  workspaceName, mode, onSwitch, onBack, uploading, submitting, isExpanded, setIsExpanded, onClose,
}: IssueCreateHeaderProps) {
  const { t } = useT("modals");
  const expandLabel = isExpanded ? t(($) => $.common.collapse_tooltip) : t(($) => $.common.expand_tooltip);
  const blocked = uploading ? t(($) => $.create_issue.mode_uploading) : submitting ? t(($) => $.create_issue.mode_submitting) : undefined;
  const methods = [
    { id: "agent", icon: Sparkles, name: t(($) => $.create_issue.mode_agent), switchLabel: t(($) => $.create_issue.switch_to_agent), tip: t(($) => $.create_issue.switch_to_agent_tooltip) },
    { id: "manual", icon: PencilLine, name: t(($) => $.create_issue.mode_manual), switchLabel: t(($) => $.create_issue.switch_to_manual), tip: t(($) => $.create_issue.switch_to_manual_tooltip) },
  ] as const;

  return (
    <div className={cn("grid shrink-0 items-center gap-x-2 gap-y-1.5 px-4 py-2 sm:px-5 sm:py-3",
      onSwitch ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)_auto]")}>
      <DialogTitle className="sr-only">
        {mode === "agent" ? t(($) => $.create_issue.sr_agent) : t(($) => $.create_issue.sr_manual)}
      </DialogTitle>
      <div className="flex min-w-0 items-center gap-1.5 text-label">
        {onBack ? (
          <button type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-label font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
            disabled={submitting || uploading} onClick={onBack}>
            <ArrowLeft aria-hidden className="size-4" />{t(($) => $.create_issue.draft_review.back)}
          </button>
        ) : <>
          {workspaceName && <>
            <span className="truncate text-muted-foreground" title={workspaceName}>{workspaceName}</span>
            <ChevronRight aria-hidden className="size-3.5 shrink-0 text-faint-foreground" />
          </>}
          <span className="shrink-0 font-semibold">
            {onSwitch ? t(($) => $.create_issue.sr_manual) : mode === "agent"
              ? t(($) => $.create_issue.agent_breadcrumb) : t(($) => $.create_issue.manual_breadcrumb)}
          </span>
        </>}
      </div>
      {onSwitch && (
        <div role="group" aria-label={t(($) => $.create_issue.mode_group)}
          className="flex items-center gap-0.5 rounded-xl bg-muted p-1 max-sm:col-span-2 max-sm:row-start-2">
          {methods.map(({ id, icon: Icon, name, switchLabel, tip }) => {
            const active = mode === id;
            return <button key={id} type="button" aria-pressed={active} aria-label={active ? name : switchLabel}
              title={active ? name : (blocked ?? tip)} disabled={!active && !!blocked}
              aria-description={active ? undefined : blocked}
              onClick={active ? undefined : onSwitch}
              className={cn("flex min-h-8 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-label font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 max-sm:min-h-11 pointer-coarse:min-h-11 sm:min-w-24",
                active ? "bg-background font-semibold text-brand shadow-sm" : "text-muted-foreground hover:bg-background/60 hover:text-foreground")}>
              <Icon aria-hidden className="size-4 shrink-0" />{name}
            </button>;
          })}
        </div>
      )}
      <div className="flex items-center gap-1 justify-self-end">
        <button type="button" onClick={() => setIsExpanded(!isExpanded)} aria-pressed={isExpanded}
          aria-label={expandLabel} title={expandLabel} className={windowControl}>
          {isExpanded ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
        </button>
        <button type="button" onClick={onClose} aria-label={t(($) => $.common.close)}
          title={t(($) => $.common.close)} className={windowControl}>
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
