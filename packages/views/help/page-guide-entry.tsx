"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CircleHelp, X } from "lucide-react";
import { Button } from "@multica/ui/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@multica/ui/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@multica/ui/components/ui/tooltip";
import { useT } from "../i18n";
import { useGuideSummary } from "./content-summary";
import type { PageGuideContext } from "./page-guide-catalog";
import { PageGuideDocsLink, PageGuideSheet, containGuideShortcuts } from "./page-guide-sheet";
import { usePageGuideSession } from "./use-page-guide-session";

type Presentation = "closed" | "summary" | "full";

/** Page-owned for layouts whose empty/list headers replace each other. */
export function usePageGuideController() {
  const [presentation, setPresentation] = useState<Presentation>("closed");
  const trigger = useRef<HTMLButtonElement>(null);
  const handingOff = useRef(false);
  const stale = useRef(false);
  const close = useCallback(() => setPresentation("closed"), []);
  const restoreFocus = useCallback(() => !stale.current && trigger.current?.isConnected ? trigger.current : false, []);
  return { presentation, setPresentation, trigger, handingOff, stale, close, restoreFocus };
}
export type PageGuideController = ReturnType<typeof usePageGuideController>;

export function PageGuideHost({ context, controller }: { context: PageGuideContext; controller: PageGuideController }) {
  return controller.presentation === "full"
    ? <PageGuideSheet context={context} open onClose={controller.close} finalFocus={controller.restoreFocus} />
    : null;
}

export function PageGuideEntry({
  context,
  controller,
  compactMode = "viewport",
}: {
  context: PageGuideContext;
  controller?: PageGuideController;
  compactMode?: "viewport" | "container";
}) {
  const { t } = useT("layout");
  const summary = useGuideSummary(context);
  const local = usePageGuideController();
  const active = controller ?? local;
  const { presentation, setPresentation, trigger, handingOff, stale, close, restoreFocus } = active;
  const containerCompact = compactMode === "container";
  return <>
    <Popover open={presentation === "summary"} onOpenChange={(next) => {
      if (next) { handingOff.current = false; stale.current = false; setPresentation("summary"); }
      else if (!handingOff.current) close();
    }}>
      <Tooltip>
        <PopoverTrigger ref={trigger} render={<TooltipTrigger />} aria-label={t(($) => $.help.introduction_for, { name: summary.title })}
          className={containerCompact
            ? "inline-flex size-7 shrink-0 items-center justify-center gap-1.5 rounded-md text-caption text-muted-foreground outline-none hover:bg-surface-hover hover:text-foreground data-popup-open:bg-surface-selected data-popup-open:text-foreground focus-visible:ring-2 focus-visible:ring-ring @[300px]/inbox:w-auto @[300px]/inbox:px-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            : "inline-flex size-8 shrink-0 items-center justify-center gap-1.5 rounded-md text-caption text-muted-foreground outline-none hover:bg-surface-hover hover:text-foreground data-popup-open:bg-surface-selected data-popup-open:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-lg:size-11 lg:w-auto lg:px-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11"}>
          <CircleHelp aria-hidden className="size-3.5" /><span className={containerCompact ? "hidden @[300px]/inbox:inline" : "hidden lg:inline"}>{t(($) => $.help.introduction)}</span>
        </PopoverTrigger>
        <TooltipContent>{t(($) => $.help.introduction_for, { name: summary.title })}</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" sideOffset={8} className="max-h-[min(var(--available-height),calc(100dvh-2rem))] w-96 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto overscroll-contain p-5" data-page-guide={context.id} data-guide-presentation="summary"
        finalFocus={() => handingOff.current ? false : restoreFocus()} onKeyDown={containGuideShortcuts}>
        {presentation === "summary" && <SummaryContent context={context} onInvalid={() => { stale.current = true; close(); }} onClose={close} onFull={() => { handingOff.current = true; setPresentation("full"); }} />}
      </PopoverContent>
    </Popover>
    {!controller && <PageGuideHost context={context} controller={active} />}
  </>;
}

function SummaryContent({ context, onInvalid, onClose, onFull }: {
  context: PageGuideContext; onInvalid: () => void; onClose: () => void; onFull: () => void;
}) {
  const { t } = useT("layout");
  const summary = useGuideSummary(context);
  const session = usePageGuideSession(context);
  const [origin] = useState(session.identity);
  const current = origin === session.identity && !session.blocked;
  useEffect(() => { if (!current) onInvalid(); }, [current, onInvalid]);
  if (!current) return null;
  return <>
    <div className="flex items-start gap-3"><PopoverTitle className="min-w-0 flex-1 text-title-sm font-semibold [overflow-wrap:anywhere]">{summary.title}</PopoverTitle><Button type="button" size="icon" variant="ghost" className="-mr-2 -mt-2 size-9 shrink-0 max-lg:size-11 pointer-coarse:size-11" aria-label={t(($) => $.help.close_introduction)} onClick={onClose}><X aria-hidden className="size-4" /></Button></div>
    <PopoverDescription className="text-body leading-6">{summary.purpose}</PopoverDescription>
    <ul className="space-y-2 text-body text-muted-foreground">{summary.points.map((point) => <li key={point} className="flex gap-2"><span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" /><span>{point}</span></li>)}</ul>
    {summary.distinction && <div className="space-y-1 text-body"><p className="font-medium">{summary.distinction.title}</p><p className="leading-6 text-muted-foreground">{summary.distinction.body}</p></div>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-border pt-3"><Button type="button" variant="ghost" className="-ml-2 gap-1.5 px-2 max-lg:min-h-11 pointer-coarse:min-h-11" onClick={onFull}>{t(($) => $.help.full_introduction)}<ArrowRight aria-hidden className="size-3.5" /></Button>{context.docsHref && <PageGuideDocsLink href={context.docsHref} onClick={onClose} />}</div>
  </>;
}
