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
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@multica/ui/components/ui/dialog";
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

  const pending = unresolvedOperations.filter((record) =>
    record.scope.workspaceId === scope.workspaceId && record.scope.viewerId === scope.viewerId &&
    record.scope.server === scope.server && isSelectionScopeCurrent(record.scope));
  const recoveryClassName = "fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border border-border bg-popover p-2 shadow-md";

  if (!operation) {
    if (!pending.length) return null;
    return <div className={recoveryClassName}>
      <Button variant="outline" size="sm" onClick={() => useSelectionActionStore.getState().restoreUnknown(pending[0]!.id, scope)}>
        {t(($) => $.host.unresolved, { count: pending.length })}
      </Button>
      <p role="status" className="text-caption text-muted-foreground">{t(($) => $.host.retained)}</p>
      {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
    </div>;
  }
  if (operation.scope.workspaceId !== scope.workspaceId || operation.scope.viewerId !== scope.viewerId ||
    !isSelectionScopeCurrent(operation.scope)) return null;

  const presentation = `${operation.id}:${presentationRevision}`;
  const close = () => setDismissed(presentation);
  const canDiscard = operation.status !== "submitting" && operation.status !== "unknown";
  const discard = () => {
    if (!canDiscard || !isSelectionScopeCurrent(operation.scope)) return;
    if (operation.action === "ask") discardSelectionChatDraft(operation);
    if (operation.action === "create_issue" || operation.action === "append_issue") {
      clearSelectionIssueDraft(operation.scope, operation.id);
    }
    useSelectionActionStore.getState().discard(operation.id, operation.scope);
  };

  return <>
    {dismissed === presentation ? <div className={recoveryClassName}>
      <Button variant="outline" size="sm" onClick={() => setDismissed(null)}>{t(($) => $.host.resume)}</Button>
      {canDiscard && <Button variant="ghost" size="sm" onClick={discard}>{operation.status === "saved" ? t(($) => $.host.finish) : t(($) => $.host.discard)}</Button>}
      {operation.status === "unknown" && <Button variant="ghost" size="sm" onClick={() => useSelectionActionStore.getState().detachUnknown(operation.id, operation.scope)}>{t(($) => $.host.keep_record)}</Button>}
      {persistenceError && <p role="status" className="text-caption text-destructive">{t(($) => $.host.storage_error)}</p>}
    </div> : <SelectionActionDestination key={presentation} operation={operation} onClose={close} />}
  </>;
}

function SelectionActionDestination({ operation, onClose }: { operation: SelectionOperation; onClose: () => void }) {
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
        {!access.isPending && <Button onClick={() => void access.refetch()}>{t(($) => $.host.retry)}</Button>}
        <Button variant="outline" onClick={onClose}>{t(($) => $.host.close)}</Button>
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
        <DialogTitle>{operation.action === "quote" ? t(($) => $.menu.quote) : t(($) => $.menu.ask)}</DialogTitle>
        {sourceFeedback}
        <SelectionChatActions operation={operation} onClose={onClose} sourceBlocked={sourceBlocked} />
      </DialogContent>
    </Dialog>;
  }
  return <SelectionTaskActions operation={operation} onClose={onClose} sourceBlocked={sourceBlocked} sourceFeedback={sourceFeedback} />;
}
