"use client";

import { useCallback, useEffect } from "react";
import { Search } from "lucide-react";
import { SidebarMenuButton, useSidebar } from "@multica/ui/components/ui/sidebar";
import {
  formatShortcut,
  getShortcutPlatform,
  shortcutMatchesEvent,
  useShortcut,
} from "@multica/core/shortcuts";
import { isImeComposing } from "@multica/core/utils";
import { useSearchStore } from "./search-store";
import { useT } from "../i18n";
import { useNavigation } from "../navigation";
import { ShortcutKeycaps } from "../common/shortcut-keycaps";
import { cn } from "@multica/ui/lib/utils";

export function SearchTrigger({ workspaceHref, workspaceName }: { workspaceHref?: string; workspaceName?: string }) {
  const { t } = useT("search");
  const { push } = useNavigation();
  const shortcut = useShortcut("openSearch");
  const { state, isCompact, setOpenMobile } = useSidebar();
  const iconCollapsed = state === "collapsed" && !isCompact;
  const label = t(($) => $.trigger.label);
  const description = workspaceHref && workspaceName ? t(($) => $.trigger.workspace_hint, { name: workspaceName }) : label;
  const hint = shortcut ? `${description} · ${formatShortcut(shortcut, getShortcutPlatform())}` : description;
  const openSearch = useCallback(() => {
    if (isCompact) setOpenMobile(false);
    if (workspaceHref) {
      // The real workspace route owns the palette and its API context.
      push(`${workspaceHref}?openSearch=true`);
    } else {
      useSearchStore.getState().setOpen(true);
    }
  }, [isCompact, setOpenMobile, workspaceHref, push]);

  useEffect(() => {
    // Workspace routes already register this shortcut in GlobalShortcuts.
    if (!workspaceHref) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || isImeComposing(event) || !shortcutMatchesEvent(shortcut, event)) return;
      event.preventDefault();
      openSearch();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [workspaceHref, shortcut, openSearch]);
  return (
    <SidebarMenuButton
      aria-label={label}
      aria-description={workspaceHref ? description : undefined}
      title={hint}
      tooltip={hint}
      className={cn("text-muted-foreground", iconCollapsed && "mx-auto")}
      onClick={openSearch}
    >
      <Search aria-hidden />
      {!iconCollapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!iconCollapsed && shortcut ? (
        <ShortcutKeycaps shortcut={shortcut} decorative className="pointer-events-none ml-auto" />
      ) : null}
    </SidebarMenuButton>
  );
}
