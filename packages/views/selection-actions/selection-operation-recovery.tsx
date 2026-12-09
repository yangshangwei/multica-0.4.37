"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { selectionChatSessionOptions } from "@multica/core/chat/selection-queries";
import { chatKeys } from "@multica/core/chat/queries";
import { selectionIssueTargetOptions, selectionReceiptOptions, selectionReceiptExecution } from "@multica/core/issues/queries";
import { useWorkspacePaths } from "@multica/core/paths";
import { isSelectionScopeCurrent, sameSelectionScope, useSelectionActionStore, type SelectionExecution, type SelectionOperation } from "@multica/core/selection-actions";
import { Button } from "@multica/ui/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@multica/ui/components/ui/dialog";
import { useNavigation } from "../navigation";
import { useT } from "../i18n";

interface RecoveryProps {
  operation: SelectionOperation;
  onClose: () => void;
}

/** Source access loss must not erase a prior write's read-only recovery path. */
export function SelectionOperationRecovery(props: RecoveryProps) {
  if (props.operation.status !== "saved" && props.operation.status !== "unknown" &&
    !(props.operation.action === "ask" && props.operation.sessionId)) return null;
  return <OperationRecovery key={props.operation.id} {...props} />;
}

function OperationRecovery({ operation, onClose }: RecoveryProps) {
  const { t } = useT("selection-actions");
  const qc = useQueryClient();
  const paths = useWorkspacePaths();
  const navigation = useNavigation();
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false);
  const issueId = operation.action === "create_issue" ? operation.issueId ?? ""
    : operation.action === "append_issue" ? operation.issueId ?? operation.targetId ?? "" : "";
  const sessionId = operation.action === "ask" ? operation.sessionId ?? "" : "";
  const issue = useQuery(selectionIssueTargetOptions(operation.scope, issueId));
  const chat = useQuery({ ...selectionChatSessionOptions(operation.scope, sessionId), enabled: !!sessionId });
  const receipt = useQuery(selectionReceiptOptions(operation.scope, issueId, operation.requestKey, operation.commentId));
  const current = () => {
    const state = useSelectionActionStore.getState();
    const active = state.operations?.find((item) => item.id === operation.id)
      ?? (state.operation?.id === operation.id ? state.operation : null);
    return isSelectionScopeCurrent(operation.scope) && active?.id === operation.id &&
      active.action === operation.action && sameSelectionScope(active.scope, operation.scope) &&
      active.requestKey === operation.requestKey && active.sessionId === operation.sessionId &&
      active.issueId === operation.issueId && active.targetId === operation.targetId;
  };
  const issueAllowed = !!issueId && !issue.isError && !issue.isFetching && issue.data?.id === issueId &&
    issue.data.workspace_id === operation.scope.workspaceId && !issue.data.collaboration;
  const chatAllowed = !!sessionId && !chat.isError && !chat.isFetching && chat.data?.id === sessionId &&
    chat.data.workspace_id === operation.scope.workspaceId;
  const unavailable = (issueId && (issue.isError || (!issue.isPending && !issue.data))) ||
    (sessionId && (chat.isError || (!chat.isPending && !chat.data)));

  const verifyIssue = async () => {
    const target = await qc.fetchQuery(selectionIssueTargetOptions(operation.scope, issueId));
    return current() && target.id === issueId && target.workspace_id === operation.scope.workspaceId && !target.collaboration;
  };
  const runRead = async (read: () => Promise<void>) => {
    if (!current() || inFlight.current) return;
    inFlight.current = true; setChecking(true); setFailed(false);
    try { await read(); }
    catch { if (current()) setFailed(true); }
    finally { inFlight.current = false; setChecking(false); }
  };
  const checkReceipt = () => runRead(async () => {
    if (!operation.requestKey || operation.status !== "unknown" || !await verifyIssue()) return;
    const result = await receipt.refetch();
    if (!current()) return;
    if (result.error || !result.data || result.data.key !== operation.requestKey ||
      (operation.commentId && result.data.comment_id !== operation.commentId)) {
      setFailed(true); return;
    }
    useSelectionActionStore.getState().finishSubmission(operation.id, operation.scope, {
      status: "saved", issueId, commentId: result.data.comment_id,
      execution: operation.execution === "none" ? "none" : selectionReceiptExecution(result.data),
    });
  });
  const openIssue = () => runRead(async () => {
    if (!await verifyIssue()) return;
    navigation.push(paths.issueDetail(issueId)); onClose();
  });
  const openChat = () => runRead(async () => {
    const target = await qc.fetchQuery(selectionChatSessionOptions(operation.scope, sessionId));
    if (!current()) return;
    if (!target || target.id !== sessionId || target.workspace_id !== operation.scope.workspaceId) { setFailed(true); return; }
    navigation.push(`${paths.chat()}?session=${encodeURIComponent(sessionId)}`); onClose();
  });

  if (!isSelectionScopeCurrent(operation.scope)) return null;
  const executionLabels: Record<SelectionExecution, string> = {
    none: "", unconfirmed: t($ => $.task.execution_unknown), queued: t($ => $.task.queued),
    accepted: t($ => $.task.accepted), running: t($ => $.task.running), blocked: t($ => $.task.blocked),
  };
  const status = operation.status === "unknown" ? t($ => $.task.result_unknown)
    : operation.action === "quote" ? t($ => $.chat.draft_saved)
    : operation.action === "create_issue" ? t($ => $.task.created)
    : operation.action === "ask" && operation.status !== "saved" ? t($ => $.chat.session_saved) : t($ => $.task.saved);

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent showMaximizeButton={false} closeLabel={t($ => $.host.close)}>
      <DialogTitle>{t($ => $.menu.label)}</DialogTitle>
      <DialogDescription>{t($ => $.host.unavailable)}</DialogDescription>
      <p role="status" className="text-body">{status}</p>
      {operation.execution !== "none" && <p className="text-body">{executionLabels[operation.execution]}</p>}
      {unavailable && <p role="alert" className="text-body">{t($ => $.task.scope_unavailable)}</p>}
      {failed && <p role="alert" className="text-body">{t($ => $.task.result_unknown)}</p>}
      <div className="flex flex-wrap gap-2">
        {issueId && <Button variant="outline" disabled={!issueAllowed || checking} onClick={() => void openIssue()}>{t($ => $.task.open_task)}</Button>}
        {operation.action === "append_issue" && operation.status === "unknown" && operation.requestKey && <Button
          variant="outline" disabled={!issueAllowed || checking} onClick={() => void checkReceipt()}>{t($ => $.task.check_result)}</Button>}
        {sessionId && <Button variant="outline" disabled={!chatAllowed || checking} onClick={() => void openChat()}>{t($ => $.chat.open_chat)}</Button>}
        {operation.action === "ask" && operation.status === "unknown" && !sessionId && <Button variant="outline" onClick={() => {
          if (!current()) return;
          void qc.invalidateQueries({ queryKey: chatKeys.sessions(operation.scope.workspaceId) });
          navigation.push(paths.chat()); onClose();
        }}>{t($ => $.chat.check_result)}</Button>}
        {unavailable && <Button variant="outline" disabled={checking} onClick={() => void runRead(async () => {
          if (issueId) await issue.refetch();
          if (sessionId) await chat.refetch();
        })}>{t($ => $.task.retry)}</Button>}
        <Button variant="outline" onClick={onClose}>{t($ => $.host.close)}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
