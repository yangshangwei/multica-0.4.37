"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@multica/core/auth";
import { discardSelectionChatDraft } from "@multica/core/chat/selection-draft";
import { clearSelectionIssueDraft } from "@multica/core/issues/stores/selection-draft-store";
import { useCurrentWorkspace } from "@multica/core/paths";
import { getCurrentSlug, subscribeToCurrentSlug } from "@multica/core/platform";
import {
  captureSelectionScope, isSelectionScopeCurrent, selectionSourceAccessOptions,
  useSelectionActionStore, type SelectionOperation,
} from "@multica/core/selection-actions";
import { Button } from "@multica/ui/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@multica/ui/components/ui/dialog";
import { useT } from "../i18n";
import { SelectionChatActions } from "../chat/selection-chat-actions";
import { SelectionTaskActions } from "./selection-task-actions";
import { SelectionOperationRecovery } from "./selection-operation-recovery";

/** Mounted once in the active workspace shell, outside retained Desktop tabs. */
export function SelectionActionHost() {
  const workspace = useCurrentWorkspace();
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
  const { t } = useT("selection-actions");

  useEffect(() => {
    if (!workspace || authStatus !== "authenticated" || currentSlug !== workspace.slug) return;
    const scope = captureSelectionScope(workspace.id, viewerId);
    if (scope) void useSelectionActionStore.getState().hydrate(scope);
  }, [workspace, viewerId, authStatus, currentSlug, generation]);

  const scope = workspace && authStatus === "authenticated"
    ? captureSelectionScope(workspace.id, viewerId) : null;
  if (!scope || !isSelectionScopeCurrent(scope)) return null;

  const belongsToScope = (record: SelectionOperation) =>
    record.scope.workspaceId === scope.workspaceId && record.scope.viewerId === scope.viewerId &&
    record.scope.server === scope.server && isSelectionScopeCurrent(record.scope);

  const pending = unresolvedOperations.filter(belongsToScope);
  const scopedOperations = (operations.length ? operations : operation ? [operation] : []).filter(belongsToScope);
  const activeOperation = operation && belongsToScope(operation) ? operation : null;
  const recoveryClassName = "fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border border-border bg-popover p-2 shadow-md";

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

  const resumeOperation = (record: SelectionOperation) => {
    if (activeOperation?.id === record.id) {
      setDismissed(null);
      return;
    }
    useSelectionActionStore.getState().activate?.(record.id, scope);
    setDismissed(null);
  };

  const presentation = activeOperation ? `${activeOperation.id}:${presentationRevision}` : null;
  const isDialogOpen = !!activeOperation && dismissed !== presentation;

  if (!isDialogOpen) {
    if (!scopedOperations.length && !pending.length) return null;
    if (!scopedOperations.length) {
      return <div className={recoveryClassName}>
        <Button variant="outline" size="sm" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
          {t(($) => $.host.unresolved, { count: pending.length })}
        </Button>
        <p role="status" className="text-caption text-muted-foreground">{t(($) => $.host.retained)}</p>
        {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
      </div>;
    }
    if (scopedOperations.length === 1) {
      const single = scopedOperations[0]!;
      return <div className={recoveryClassName}>
        <Button variant="outline" size="sm" onClick={() => resumeOperation(single)}>{t(($) => $.host.resume)}</Button>
        {canDiscardOperation(single) && <Button variant="ghost" size="sm" onClick={() => discardOperation(single)}>{single.status === "saved" ? t(($) => $.host.finish) : t(($) => $.host.discard)}</Button>}
        {single.status === "unknown" && <Button variant="ghost" size="sm" onClick={() => useSelectionActionStore.getState().detachUnknown(single.id, single.scope)}>{t(($) => $.host.keep_record)}</Button>}
        {pending.length > 0 && <Button variant="outline" size="sm" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
          {t(($) => $.host.unresolved, { count: pending.length })}
        </Button>}
        {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
      </div>;
    }
    return <div className={recoveryClassName}>
      <span className="text-caption text-muted-foreground">{t(($) => $.host.unfinished_count, { count: scopedOperations.length })}</span>
      {scopedOperations.map((record, index) => <div key={record.id} className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={() => resumeOperation(record)}>
          {`${actionLabel(record)} #${index + 1}`}
        </Button>
        {canDiscardOperation(record) && <Button variant="ghost" size="sm" aria-label={`${t(($) => $.host.discard_short)} ${actionLabel(record)} #${index + 1}`} onClick={() => discardOperation(record)}>
          {record.status === "saved" ? t(($) => $.host.finish) : t(($) => $.host.discard_short)}
        </Button>}
      </div>)}
      {pending.length > 0 && <Button variant="outline" size="sm" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
        {t(($) => $.host.unresolved, { count: pending.length })}
      </Button>}
      {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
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
