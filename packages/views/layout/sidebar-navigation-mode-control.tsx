"use client";

import { PanelLeft } from "lucide-react";
import type { SidebarNavigationMode } from "@multica/core/navigation";
import { Button } from "@multica/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@multica/ui/components/ui/dropdown-menu";
import { useT } from "../i18n";

export function SidebarNavigationModeControl({ mode, onModeChange, disabled = false, compact = false }: {
  mode: SidebarNavigationMode;
  onModeChange: (mode: SidebarNavigationMode) => void;
  disabled?: boolean;
  /** Icon rail presentation; independent of the content mode. */
  compact?: boolean;
}) {
  const { t } = useT("layout");
  const label = t(($) => $.navigation.mode);
  const modes = [{ value: "simple", label: t(($) => $.navigation.simple) }, { value: "full", label: t(($) => $.navigation.full) }] as const;
  if (compact) return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" disabled={disabled} aria-label={label} title={label} className="[@media(any-pointer:coarse)]:size-11"><PanelLeft aria-hidden /></Button>} />
    <DropdownMenuContent side="right" align="end"><DropdownMenuRadioGroup value={mode} onValueChange={(value) => { if (value === "simple" || value === "full") onModeChange(value); }}>
      {modes.map((item) => <DropdownMenuRadioItem key={item.value} value={item.value} className="min-h-8 [@media(any-pointer:coarse)]:min-h-11">{item.label}</DropdownMenuRadioItem>)}
    </DropdownMenuRadioGroup></DropdownMenuContent>
  </DropdownMenu>;
  return <div role="group" aria-label={label} className="flex min-w-0 gap-1 rounded-lg bg-sidebar-accent/50 p-1">
    {modes.map((item) => <Button key={item.value} variant={mode === item.value ? "secondary" : "ghost"} size="sm" aria-pressed={mode === item.value} disabled={disabled}
      className="min-w-0 flex-1 max-lg:min-h-11 [@media(any-pointer:coarse)]:min-h-11" onClick={() => onModeChange(item.value)}>{item.label}</Button>)}
  </div>;
}
