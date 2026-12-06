"use client";

import { useId, useState, type Ref } from "react";
import { ChevronDown } from "lucide-react";
import type { Workspace } from "@multica/core/types";
import { Button } from "@multica/ui/components/ui/button";
import { cn } from "@multica/ui/lib/utils";
import { matchesPinyin } from "../editor/extensions/pinyin-match";
import { PropertyPicker, PickerItem } from "../issues/components/pickers/property-picker";
import { WorkspaceAvatar } from "../workspace/workspace-avatar";
import { useT } from "../i18n";

export function PersonalWorkWorkspacePicker({
  workspaces,
  selectedId,
  onSelect,
  disabled,
  pending,
  error,
  hasData,
  onRetry,
  triggerRef,
}: {
  workspaces: Workspace[];
  selectedId: string;
  onSelect: (workspaceId: string) => void;
  disabled: boolean;
  pending: boolean;
  error: boolean;
  hasData: boolean;
  onRetry: () => void;
  /** Restore focus when the owning workspace form replaces this trigger. */
  triggerRef?: Ref<HTMLButtonElement>;
}) {
  const { t } = useT("collaboration");
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  if (disabled && open) setOpen(false);

  const selected = workspaces.find((workspace) => workspace.id === selectedId);
  const search = query.trim().toLowerCase();
  const options = hasData ? workspaces.filter((workspace) => !search ||
    workspace.name.toLowerCase().includes(search) || workspace.slug.toLowerCase().includes(search) ||
    matchesPinyin(workspace.name, search)) : [];
  const unavailable = Boolean(selectedId) && !selected && hasData && !pending && !error;

  return <div className="min-w-0 space-y-2 text-body">
    <span className="block">{t(($) => $.personalWork.workspace)}</span>
    <PropertyPicker
      open={open && !disabled}
      onOpenChange={(next) => { if (!disabled) setOpen(next); }}
      triggerAriaLabel={t(($) => $.personalWork.workspace)}
      triggerAriaDescription={selected ? `${selected.name} ${selected.slug}` : t(($) => $.personalWork.chooseWorkspace)}
      triggerRender={<Button ref={triggerRef} type="button" variant="outline" disabled={disabled} className="h-auto min-h-11 w-full min-w-0 justify-start gap-3 py-2 text-left" />}
      trigger={<>
        {selected && <span aria-hidden="true" className="shrink-0"><WorkspaceAvatar name={selected.name} avatarUrl={selected.avatar_url} size="md" /></span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate">{selected?.name ?? t(($) => $.personalWork.chooseWorkspace)}</span>
          {selected && <span className="block truncate text-caption font-normal text-muted-foreground">{selected.slug}</span>}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </>}
      align="start"
      width="w-(--anchor-width) max-w-[calc(100vw-2rem)]"
      contentClassName="max-h-(--available-height) overflow-hidden [&>div]:shrink-0 [&>div[role=listbox]]:min-h-0 [&>div[role=listbox]]:shrink [&>div[role=listbox]]:overscroll-contain"
      searchable
      searchPlaceholder={t(($) => $.personalWork.workspaceSearch)}
      onSearchChange={setQuery}
      listboxId={listboxId}
      listboxLabel={t(($) => $.personalWork.workspace)}
      navigationResetKey={JSON.stringify([selectedId, options.map((workspace) => workspace.id)])}
      header={error ? <div className="space-y-1 px-3 py-2">
        <p role="alert" className="text-caption text-destructive">{t(($) => $.personalWork.workspaceFailed)}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>{t(($) => $.personalWork.refresh)}</Button>
      </div> : undefined}
    >
      {!hasData && !error && <p role="status" className="px-2 py-3 text-caption text-muted-foreground">{t(($) => $.personalWork.workspaceLoading)}</p>}
      {hasData && !error && workspaces.length === 0 && <p role="status" className="px-2 py-3 text-caption text-muted-foreground">{t(($) => $.personalWork.noWorkspace)}</p>}
      {hasData && workspaces.length > 0 && options.length === 0 && <p role="status" className="px-2 py-3 text-caption text-muted-foreground">{t(($) => $.personalWork.workspaceNoMatches)}</p>}
      {options.map((workspace) => <PickerItem
        key={workspace.id}
        optionId={`${listboxId}-${workspace.id}`}
        ariaLabel={`${workspace.name} ${workspace.slug}`}
        selected={workspace.id === selectedId}
        disabled={disabled}
        className={cn("min-h-11 py-2", workspace.id === selectedId && "bg-accent/50 font-medium")}
        onClick={() => {
          if (disabled) return;
          onSelect(workspace.id);
          setOpen(false);
        }}
      >
        <span aria-hidden="true" className="shrink-0"><WorkspaceAvatar name={workspace.name} avatarUrl={workspace.avatar_url} size="md" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{workspace.name}</span>
          <span className="block truncate text-caption font-normal text-muted-foreground">{workspace.slug}</span>
        </span>
      </PickerItem>)}
    </PropertyPicker>
    <p className="text-caption text-muted-foreground">{t(($) => $.personalWork.workspaceHint)}</p>
    {unavailable && <p role="alert" className="text-caption text-destructive">{t(($) => $.personalWork.workspaceUnavailable)}</p>}
  </div>;
}
