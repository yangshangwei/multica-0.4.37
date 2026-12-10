"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronUp, Layers, ListPlus, MessageCircleQuestion, MessageSquareQuote, PlusCircle, X } from "lucide-react";
import { useAuthStore } from "@multica/core/auth";
import { discardSelectionChatDraft } from "@multica/core/chat/selection-draft";
import { clearSelectionIssueDraft } from "@multica/core/issues/stores/selection-draft-store";
import { useCurrentWorkspace, useWorkspaceScope } from "@multica/core/paths";
import { getCurrentSlug, subscribeToCurrentSlug } from "@multica/core/platform";
import {
  bindSelectionHostWorkspace, captureSelectionScope, isSelectionScopeCurrent, selectionSourceAccessOptions,
  useSelectionActionStore, type SelectionOperation,
} from "@multica/core/selection-actions";
import { Button } from "@multica/ui/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@multica/ui/components/ui/dialog";
import { usePopupVisibility } from "@multica/ui/components/ui/popup-visibility";
import { useT } from "../i18n";
import { SelectionChatActions } from "../chat/selection-chat-actions";
import { SelectionTaskActions } from "./selection-task-actions";
import { SelectionOperationRecovery } from "./selection-operation-recovery";

/** Mounted once in the active workspace shell, outside retained Desktop tabs. */
export function SelectionActionHost() {
  const workspace = useCurrentWorkspace();
  const explicitScope = useWorkspaceScope();
  const visible = usePopupVisibility();
  const viewerId = useAuthStore((state) => state.user?.id);
  const authStatus = useAuthStore((state) => state.status);
  const currentSlug = useSyncExternalStore(subscribeToCurrentSlug, getCurrentSlug, () => null);
  const generation = useSelectionActionStore((state) => state.generation);
  const operation = useSelectionActionStore((state) => state.operation);
  const operations = useSelectionActionStore((state) => state.operations) ?? [];
  const unresolvedOperations = useSelectionActionStore((state) => state.unresolvedOperations);
  const presentationRevision = useSelectionActionStore((state) => state.presentationRevision);
  const persistenceError = useSelectionActionStore((state) => state.persistenceError);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const { t } = useT("selection-actions");

  const explicitWorkspaceId = explicitScope && workspace && explicitScope.id === workspace.id && visible ? workspace.id : null;
  const readyForScope = explicitScope ? Boolean(explicitWorkspaceId) : currentSlug === workspace?.slug;

  useLayoutEffect(() => {
    if (!explicitWorkspaceId || authStatus !== "authenticated") return;
    return bindSelectionHostWorkspace(explicitWorkspaceId);
  }, [explicitWorkspaceId, authStatus]);

  useEffect(() => {
    if (!workspace || authStatus !== "authenticated" || !readyForScope) return;
    const scope = captureSelectionScope(workspace.id, viewerId);
    if (scope) void useSelectionActionStore.getState().hydrate(scope);
  }, [workspace, viewerId, authStatus, readyForScope, generation]);

  const rawScope = workspace && authStatus === "authenticated" && readyForScope
    ? captureSelectionScope(workspace.id, viewerId) : null;
  const scope = rawScope && isSelectionScopeCurrent(rawScope) ? rawScope : null;

  const belongsToScope = (record: SelectionOperation) =>
    Boolean(scope) && record.scope.workspaceId === scope!.workspaceId && record.scope.viewerId === scope!.viewerId &&
    record.scope.server === scope!.server && isSelectionScopeCurrent(record.scope);

  const pending = scope ? unresolvedOperations.filter(belongsToScope) : [];
  const scopedOperations = scope
    ? (operations.length ? operations : operation ? [operation] : []).filter(belongsToScope)
    : [];
  const activeOperation = scope && operation && belongsToScope(operation) ? operation : null;
  const presentation = activeOperation ? `${activeOperation.id}:${presentationRevision}` : null;
  const isDialogOpen = !!activeOperation && dismissed !== presentation;
  const showMultiList = Boolean(scope) && !isDialogOpen && scopedOperations.length > 1 && listOpen;

  useEffect(() => {
    if (!showMultiList) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setListOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setListOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMultiList]);

  useEffect(() => {
    if (!scope || isDialogOpen || scopedOperations.length <= 1) {
      setListOpen(false);
    }
  }, [scope, isDialogOpen, scopedOperations.length]);

  if (!scope) return null;

  const dockWrapperClassName = "absolute bottom-4 left-1/2 z-40 flex max-w-[calc(100%-var(--chat-launcher-clearance)-1rem)] -translate-x-1/2 flex-col items-center gap-1.5";
  const pillClassName = "flex items-center gap-1 rounded-full bg-surface-raised p-1 text-popover-foreground shadow-[var(--floating-shadow)] ring-1 ring-surface-border";
  const cardClassName = "flex flex-wrap items-center justify-center gap-2 rounded-xl bg-surface-raised px-3 py-2 text-popover-foreground shadow-[var(--floating-shadow)] ring-1 ring-surface-border";

  const canDiscardOperation = (record: SelectionOperation) =>
    record.status !== "submitting" && record.status !== "unknown";

  const discardOperation = (record: SelectionOperation) => {
    if (!canDiscardOperation(record) || !isSelectionScopeCurrent(record.scope)) return;
    if (record.action === "ask") discardSelectionChatDraft(record);
    if (record.action === "create_issue" || record.action === "append_issue") {
      clearSelectionIssueDraft(record.scope, record.id);
    }
    useSelectionActionStore.getState().discard(record.id, record.scope);
  };

  const actionLabel = (record: SelectionOperation) =>
    record.action === "quote" ? t(($) => $.menu.quote)
      : record.action === "ask" ? t(($) => $.menu.ask)
      : record.action === "create_issue" ? t(($) => $.menu.create_issue)
      : t(($) => $.menu.append_issue);

  const actionIcon = (record: SelectionOperation) => {
    const iconClassName = "size-3.5 shrink-0 text-muted-foreground";
    if (record.action === "quote") return <MessageSquareQuote className={iconClassName} aria-hidden="true" />;
    if (record.action === "ask") return <MessageCircleQuestion className={iconClassName} aria-hidden="true" />;
    if (record.action === "create_issue") return <PlusCircle className={iconClassName} aria-hidden="true" />;
    return <ListPlus className={iconClassName} aria-hidden="true" />;
  };

  const resumeOperation = (record: SelectionOperation) => {
    setListOpen(false);
    if (activeOperation?.id === record.id) {
      setDismissed(null);
      return;
    }
    useSelectionActionStore.getState().activate?.(record.id, scope);
    setDismissed(null);
  };

  if (!isDialogOpen) {
    if (!scopedOperations.length && !pending.length) return null;
    if (!scopedOperations.length) {
      return <div role="region" aria-label={t(($) => $.host.unresolved, { count: pending.length })} className={dockWrapperClassName}>
        <div className={cardClassName}>
          <Button variant="outline" size="sm" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
            {t(($) => $.host.unresolved, { count: pending.length })}
          </Button>
          <p role="status" className="text-caption text-muted-foreground">{t(($) => $.host.retained)}</p>
          {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
        </div>
      </div>;
    }
    if (scopedOperations.length === 1) {
      const single = scopedOperations[0]!;
      return <div role="region" aria-label={t(($) => $.host.resume)} className={dockWrapperClassName}>
        {persistenceError && <p role="status" className="rounded-md bg-surface-raised px-2.5 py-1 text-caption text-destructive shadow-[var(--menu-shadow)] ring-1 ring-surface-border">{t(($) => $.host.storage_error)}</p>}
        <div className={pillClassName}>
          <Button variant="ghost" size="sm" className="h-7 rounded-full px-3 text-caption font-medium" onClick={() => resumeOperation(single)}>
            {t(($) => $.host.resume)}
          </Button>
          {canDiscardOperation(single) && <>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
            {single.status === "saved" ? (
              <Button variant="ghost" size="sm" className="h-7 rounded-full px-2.5 text-caption text-muted-foreground hover:text-foreground" onClick={() => discardOperation(single)}>
                {t(($) => $.host.finish)}
              </Button>
            ) : (
              <Button variant="ghost" size="icon-sm" className="size-7 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={t(($) => $.host.discard)} title={t(($) => $.host.discard)} onClick={() => discardOperation(single)}>
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </>}
          {single.status === "unknown" && <>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
            <Button variant="ghost" size="sm" className="h-7 rounded-full px-2.5 text-caption text-muted-foreground hover:text-foreground" onClick={() => useSelectionActionStore.getState().detachUnknown(single.id, single.scope)}>
              {t(($) => $.host.keep_record)}
            </Button>
          </>}
          {pending.length > 0 && <>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
            <Button variant="ghost" size="sm" className="h-7 rounded-full px-2.5 text-caption" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
              {t(($) => $.host.unresolved, { count: pending.length })}
            </Button>
          </>}
        </div>
      </div>;
    }
    return <div ref={dockRef} role="region" aria-label={t(($) => $.host.unfinished_count, { count: scopedOperations.length })} className={dockWrapperClassName}>
      {showMultiList && <div className="mb-0.5 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-surface-raised p-1.5 text-popover-foreground shadow-[var(--floating-shadow)] ring-1 ring-surface-border">
        <div className="max-h-64 space-y-0.5 overflow-y-auto">
          {scopedOperations.map((record, index) => <div key={record.id} className="flex items-center gap-1 rounded-lg px-1 py-0.5 transition-colors hover:bg-surface-hover">
            <Button variant="ghost" size="sm" className="h-8 min-w-0 flex-1 justify-start gap-2 px-2 text-caption font-normal hover:bg-transparent" onClick={() => resumeOperation(record)}>
              {actionIcon(record)}
              <span className="truncate">{`${actionLabel(record)} #${index + 1}`}</span>
            </Button>
            {canDiscardOperation(record) && (
              record.status === "saved" ? (
                <Button variant="ghost" size="sm" className="h-7 shrink-0 px-2 text-caption text-muted-foreground hover:text-foreground" aria-label={`${t(($) => $.host.finish)} ${actionLabel(record)} #${index + 1}`} onClick={() => discardOperation(record)}>
                  {t(($) => $.host.finish)}
                </Button>
              ) : (
                <Button variant="ghost" size="icon-sm" className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`${t(($) => $.host.discard_short)} ${actionLabel(record)} #${index + 1}`} title={t(($) => $.host.discard_short)} onClick={() => discardOperation(record)}>
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              )
            )}
          </div>)}
        </div>
      </div>}
      {persistenceError && <p role="status" className="rounded-md bg-surface-raised px-2.5 py-1 text-caption text-destructive shadow-[var(--menu-shadow)] ring-1 ring-surface-border">{t(($) => $.host.storage_error)}</p>}
      <div className={pillClassName}>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showMultiList}
          aria-haspopup="true"
          className="h-7 gap-1.5 rounded-full px-3 text-caption font-medium"
          onClick={() => setListOpen((prev) => !prev)}
        >
          <Layers className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{t(($) => $.host.unfinished_count, { count: scopedOperations.length })}</span>
          <ChevronUp className={`size-3.5 text-muted-foreground transition-transform duration-150 ${showMultiList ? "rotate-180" : ""}`} aria-hidden="true" />
        </Button>
        {pending.length > 0 && <>
          <span className="h-4 w-px bg-border" aria-hidden="true" />
          <Button variant="ghost" size="sm" className="h-7 rounded-full px-2.5 text-caption" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
            {t(($) => $.host.unresolved, { count: pending.length })}
          </Button>
        </>}
      </div>
    </div>;
  }

  const close = () => {
    const state = useSelectionActionStore.getState();
    const live = state.operations?.find((item) => item.id === activeOperation.id)
      ?? (state.operation?.id === activeOperation.id ? state.operation : activeOperation);
    if (live.status === "saved") {
      discardOperation(live);
      return;
    }
    setDismissed(presentation);
  };

  const onDiscard = canDiscardOperation(activeOperation) ? () => discardOperation(activeOperation) : undefined;

  return <SelectionActionDestination key={presentation!} operation={activeOperation} onClose={close} onDiscard={onDiscard} />;
}

function SelectionActionDestination({ operation, onClose, onDiscard }: { operation: SelectionOperation; onClose: () => void; onDiscard?: () => void }) {
  const { t } = useT("selection-actions");
  const access = useQuery(selectionSourceAccessOptions(operation));
  const persistenceError = useSelectionActionStore((state) => state.persistenceError);
  if (!isSelectionScopeCurrent(operation.scope)) return null;
  if (access.data !== true) {
    if (!access.isPending && (operation.status === "saved" || operation.status === "unknown" || (operation.action === "ask" && operation.sessionId))) {
      return <SelectionOperationRecovery operation={operation} onClose={onClose} />;
    }
    return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent showMaximizeButton={false} closeLabel={t(($) => $.host.close)}>
        <DialogTitle>{t(($) => $.menu.label)}</DialogTitle>
        <DialogDescription>{access.isPending ? t(($) => $.host.checking) : t(($) => $.host.unavailable)}</DialogDescription>
        <div className="flex flex-wrap items-center gap-2">
          {!access.isPending && <Button onClick={() => void access.refetch()}>{t(($) => $.host.retry)}</Button>}
          {onDiscard && <Button variant="ghost" onClick={onDiscard}>{t(($) => $.host.discard_short)}</Button>}
          <Button variant="outline" onClick={onClose}>{t(($) => $.host.close)}</Button>
        </div>
      </DialogContent>
    </Dialog>;
  }
  const sourceBlocked = access.isError;
  const sourceFeedback = <>
    {sourceBlocked && <div role="alert" className="space-y-2 text-body">
    <p>{t(($) => $.host.unavailable)}</p>
    <Button variant="outline" disabled={access.isFetching} onClick={() => void access.refetch()}>{t(($) => $.host.retry)}</Button>
    </div>}
    {persistenceError && <p role="status" className="text-body text-destructive">{t(($) => $.host.storage_error)}</p>}
  </>;
  if (operation.action === "quote" || operation.action === "ask") {
    return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-xl" closeLabel={t(($) => $.host.close)}>
        <DialogHeader className="pr-16">
          <DialogTitle>{operation.action === "quote" ? t(($) => $.menu.quote) : t(($) => $.menu.ask)}</DialogTitle>
          <DialogDescription>{t(($) => $.chat.privacy)}</DialogDescription>
        </DialogHeader>
        {sourceFeedback}
        <SelectionChatActions operation={operation} onClose={onClose} onDiscard={onDiscard} sourceBlocked={sourceBlocked} />
      </DialogContent>
    </Dialog>;
  }
  return <SelectionTaskActions operation={operation} onClose={onClose} onDiscard={onDiscard} sourceBlocked={sourceBlocked} sourceFeedback={sourceFeedback} />;
}
