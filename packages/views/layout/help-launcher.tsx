"use client";

import {
  BookOpen,
  CircleHelp,
  FileText,
  MessageCircle,
} from "lucide-react";
import type { ReactNode } from "react";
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
import { SidebarWidthMenu } from "@multica/ui/components/ui/sidebar";
import { useModalStore } from "@multica/core/modals";
import { useConfigStore } from "@multica/core/config";
import { paths, useWorkspaceSlug } from "@multica/core/paths";
import { AppLink } from "../navigation";
import { useT } from "../i18n";

export function HelpLauncher({ versionSlot, tooltip = false }: { versionSlot?: ReactNode; tooltip?: boolean } = {}) {
  const { t } = useT("layout");
  const serverVersion = useConfigStore((state) => state.serverVersion);
  // Nullable on purpose: this menu lives in the dashboard sidebar, which is
  // always workspace-scoped, but reading the slug defensively keeps the Help
  // menu from being the thing that throws if it is ever mounted elsewhere.
  const workspaceSlug = useWorkspaceSlug();
  const trigger = <DropdownMenuTrigger
    render={<TooltipTrigger data-slot="dropdown-menu-trigger" />}
    aria-label={t(($) => $.help.trigger)}
    title={t(($) => $.help.trigger)}
    className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-hidden transition-colors cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-foreground data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring max-lg:size-11 [@media(any-pointer:coarse)]:size-11"
  >
    <CircleHelp className="size-4" />
  </DropdownMenuTrigger>;
  return (
    <DropdownMenu>
      <Tooltip>{trigger}<TooltipContent side="right" hidden={!tooltip}>{t(($) => $.help.trigger)}</TooltipContent></Tooltip>
      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className="min-w-40 max-w-56 max-lg:[&_[role=menuitem]]:min-h-11 [@media(any-pointer:coarse)]:[&_[role=menuitem]]:min-h-11"
      >
        {/* Reference pages and feedback are served by this deployment. */}
        {workspaceSlug ? (
          <>
          <DropdownMenuItem
            render={
              <AppLink href={paths.workspace(workspaceSlug).docs()} />
            }
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t(($) => $.help.docs)}
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<AppLink href={paths.workspace(workspaceSlug).changelog()} />}
          >
            <FileText aria-hidden="true" className="h-3.5 w-3.5" />
            {t(($) => $.help.changelog)}
          </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem
          onClick={() => useModalStore.getState().open("feedback")}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {t(($) => $.help.feedback)}
        </DropdownMenuItem>
        <SidebarWidthMenu />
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
