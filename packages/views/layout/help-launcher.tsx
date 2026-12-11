"use client";

import {
  BookOpen,
  CircleHelp,
  FileText,
  MessageCircle,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@multica/ui/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@multica/ui/components/ui/tooltip";
import { useModalStore } from "@multica/core/modals";
import { useConfigStore } from "@multica/core/config";
import { paths, useWorkspaceSlug } from "@multica/core/paths";
import { AppLink } from "../navigation";
import { useT } from "../i18n";
import type { PageGuideContext } from "../help/page-guide-catalog";
import { useGuideSummary } from "../help/content-summary";

/** One assistance directory for the question mark and account submenu. */
export function HelpMenuContent({ versionSlot, onFeedback, pageGuide, onPageIntroduction }: { versionSlot?: ReactNode; onFeedback?: () => void; pageGuide?: PageGuideContext | null; onPageIntroduction?: () => void }) {
  const { t } = useT("layout");
  const serverVersion = useConfigStore((state) => state.serverVersion);
  const workspaceSlug = useWorkspaceSlug();
  const docsHref = workspaceSlug ? paths.workspace(workspaceSlug).docs() : paths.account({ help: "docs" });
  const changelogHref = workspaceSlug ? paths.workspace(workspaceSlug).changelog() : paths.account({ help: "changelog" });
  return <>
        {pageGuide && onPageIntroduction ? <CurrentPageIntroduction context={pageGuide} onOpen={onPageIntroduction} /> : null}
        {/* Reference pages and feedback are served by this deployment. */}
        <DropdownMenuItem render={<AppLink href={docsHref} />}>
          <BookOpen className="h-3.5 w-3.5" />
          {t(($) => $.help.docs)}
        </DropdownMenuItem>
        <DropdownMenuItem render={<AppLink href={changelogHref} />}>
          <FileText aria-hidden="true" className="h-3.5 w-3.5" />
          {t(($) => $.help.changelog)}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={onFeedback ?? (() => useModalStore.getState().open("feedback"))}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {t(($) => $.help.feedback)}
        </DropdownMenuItem>
        {(versionSlot || serverVersion) && <DropdownMenuSeparator />}
        {/* Platform build info inherits this menu's context. Interactive rows
            use DropdownMenuItem for keyboard navigation and dismissal; only
            DropdownMenuLabel requires a DropdownMenuGroup ancestor. */}
        {versionSlot}
        {serverVersion && (
          /* DropdownMenuLabel renders Base UI's Menu.GroupLabel, which reads a
             Menu.Group context and throws if it has no Group ancestor. It must
             always be wrapped in a DropdownMenuGroup — without it the Help menu
             crashes the whole app on open (no error boundary sits above the
             sidebar). */
          <DropdownMenuGroup>
            <DropdownMenuLabel className="font-normal break-words">
              {t(($) => $.help.server_version, { version: serverVersion })}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
        )}
  </>;
}

function CurrentPageIntroduction({ context, onOpen }: { context: PageGuideContext; onOpen: () => void }) {
  const { t } = useT("layout");
  const summary = useGuideSummary(context);
  return <><DropdownMenuItem aria-label={t(($) => $.help.current_introduction)} onClick={onOpen} className="gap-2.5 py-2"><CircleHelp aria-hidden className="size-4" /><span className="min-w-0"><span className="block">{t(($) => $.help.current_introduction)}</span><span className="mt-0.5 block text-caption text-muted-foreground [overflow-wrap:anywhere]">{summary.title}</span></span></DropdownMenuItem><DropdownMenuSeparator /></>;
}

export function HelpLauncher({ versionSlot, tooltip = false, onFeedback, lifecycleKey, pageGuide, onPageIntroduction }: {
  versionSlot?: ReactNode;
  tooltip?: boolean;
  onFeedback?: () => void;
  lifecycleKey?: string;
  pageGuide?: PageGuideContext | null;
  onPageIntroduction?: () => void;
} = {}) {
  const { t } = useT("layout");
  const [open, setOpen] = useState(false);
  const handingOff = useRef(false);
  useEffect(() => { setOpen(false); }, [lifecycleKey]);
  return <DropdownMenu open={open} onOpenChange={(next) => {
    if (next) handingOff.current = false;
    setOpen(next);
  }}>
    <Tooltip>
      <DropdownMenuTrigger
        render={<TooltipTrigger data-slot="dropdown-menu-trigger" />}
        aria-label={t(($) => $.help.trigger)}
        title={t(($) => $.help.trigger)}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-hidden transition-colors cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-foreground data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring max-lg:size-11 [@media(any-pointer:coarse)]:size-11"
      ><CircleHelp aria-hidden className="size-4" /></DropdownMenuTrigger>
      <TooltipContent side="right" hidden={!tooltip}>{t(($) => $.help.trigger)}</TooltipContent>
    </Tooltip>
    <DropdownMenuContent align="start" side="top" sideOffset={8}
      finalFocus={() => handingOff.current ? false : true}
      className="min-w-40 max-w-56 max-lg:[&_[role=menuitem]]:min-h-11 [@media(any-pointer:coarse)]:[&_[role=menuitem]]:min-h-11">
      <HelpMenuContent versionSlot={versionSlot} pageGuide={pageGuide} onPageIntroduction={onPageIntroduction ? () => { handingOff.current = true; setOpen(false); onPageIntroduction(); } : undefined} onFeedback={() => {
        handingOff.current = true;
        setOpen(false);
        if (onFeedback) onFeedback();
        else useModalStore.getState().open("feedback");
      }} />
    </DropdownMenuContent>
  </DropdownMenu>;
}
