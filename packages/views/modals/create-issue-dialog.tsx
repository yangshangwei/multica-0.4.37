"use client";

import { useLayoutEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@multica/ui/lib/utils";
import { Dialog, DialogContent } from "@multica/ui/components/ui/dialog";
import {
  useCreateModeStore,
  type CreateMode,
} from "@multica/core/issues/stores/create-mode-store";
import { AgentCreatePanel } from "./quick-create-issue";
import { ManualCreatePanel, manualDialogContentClass } from "./create-issue";
import { sourceContextPreviewOptions } from "@multica/core/issues/queries";
import { useIssueDraftStore } from "@multica/core/issues/stores/draft-store";
import { getShortcut, isPlainShortcut, shortcutMatchesEvent } from "@multica/core/shortcuts";
import { isImeComposing } from "@multica/core/utils";
import { useIssueDraftWorkspace } from "./use-issue-draft-workspace";
import { useWorkspaceId } from "@multica/core/hooks";

/**
 * Shell that owns the single `<Dialog>` AND `<DialogContent>` for the
 * create-issue flow. Mode switching unmounts/mounts only the inner panel
 * body — the Portal, Backdrop, and Popup all stay in the DOM, so Base UI
 * never replays the open animation. That's what makes the switch feel
 * instant; an earlier version put `<DialogContent>` inside each panel and
 * the close→open animation cycle still fired on every toggle.
 *
 * `initialMode` comes from the modal registry (`quick-create-issue` →
 * agent, `create-issue` → manual). Subsequent switches are local state
 * only and never round-trip through the modal store.
 *
 * Carry payload: when a panel switches mode it can hand a payload up via
 * `onSwitchMode`; the shell stores it as the next panel's `data` so seeding
 * works exactly like a fresh open.
 *
 * Manual-mode `isExpanded` is lifted up because it drives `DialogContent`'s
 * className — the className lives here in the shell since the Popup is here,
 * but the toggle for that state lives in the manual panel body.
 */
export function CreateIssueDialog({
  onClose,
  initialMode,
  data,
}: {
  onClose: () => void;
  initialMode: CreateMode;
  data?: Record<string, unknown> | null;
}) {
  const anchorCommentId = typeof data?.anchor_comment_id === "string"
    ? data.anchor_comment_id
    : null;
  if (anchorCommentId) {
    return (
      <SourceContextCreateIssueDialog
        onClose={onClose}
        initialMode={initialMode}
        data={data}
        anchorCommentId={anchorCommentId}
      />
    );
  }
  return <CreateIssueDialogBody
    key={data?.current_iteration_id != null ? `${data.workspace_id}:${data.current_iteration_id}` : undefined}
    onClose={onClose} initialMode={initialMode} data={data}
  />;
}

function SourceContextCreateIssueDialog({
  onClose,
  initialMode,
  data,
  anchorCommentId,
}: {
  onClose: () => void;
  initialMode: CreateMode;
  data?: Record<string, unknown> | null;
  anchorCommentId: string;
}) {
  const wsId = useWorkspaceId();
  const [draftReady, setDraftReady] = useState(false);
  const [sourceContextExpanded, setSourceContextExpanded] = useState(false);
  const sourceQuery = useQuery(sourceContextPreviewOptions(wsId, anchorCommentId));

  useLayoutEffect(() => {
    useIssueDraftStore.getState().beginIsolatedDraft();
    setDraftReady(true);
    return () => useIssueDraftStore.getState().endIsolatedDraft();
  }, []);

  if (!draftReady) return null;

  return (
    <CreateIssueDialogBody
      onClose={onClose}
      initialMode={initialMode}
      data={data}
      sourceContextExpanded={sourceContextExpanded}
      sourceContextData={{
        anchor_comment_id: anchorCommentId,
        source_context_preview: sourceQuery.isError || sourceQuery.isFetching
          ? undefined
          : sourceQuery.data,
        source_context_loading: sourceQuery.isLoading || sourceQuery.isFetching,
        source_context_failed: sourceQuery.isError,
        source_context_error: sourceQuery.error,
        source_context_refetch: sourceQuery.refetch,
        source_context_expanded: sourceContextExpanded,
        source_context_on_expanded_change: setSourceContextExpanded,
      }}
    />
  );
}

function CreateIssueDialogBody({
  onClose,
  initialMode,
  data,
  sourceContextData,
  sourceContextExpanded = false,
}: {
  onClose: () => void;
  initialMode: CreateMode;
  data?: Record<string, unknown> | null;
  sourceContextData?: Record<string, unknown>;
  sourceContextExpanded?: boolean;
}) {
  const setLastMode = useCreateModeStore((s) => s.setLastMode);
  const scopedIteration = data?.current_iteration_id != null;
  const [mode, setMode] = useState<CreateMode>(scopedIteration ? "manual" : initialMode);
  const [panelData, setPanelData] = useState(data ?? null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [needsAssistSpace, setNeedsAssistSpace] = useState(false);
  const wsId = useWorkspaceId();
  const review = useIssueDraftWorkspace(wsId, mode, JSON.stringify([
    data?.anchor_comment_id, data?.parent_issue_id, data?.current_iteration_id,
    sourceContextData?.source_context_preview && (sourceContextData.source_context_preview as { capture_token?: string }).capture_token,
  ]), onClose);
  // Opener defaults have already been copied into the live slots by
  // prepare. A remount must not reselect a previous actor, date or project.
  const reviewProps = {
    ...review,
    start: (source: Parameters<typeof review.start>[0]) => {
      if (mode === "agent") {
        setPanelData((previous) => previous ? {
          parent_issue_id: previous.parent_issue_id,
          parent_issue_identifier: previous.parent_issue_identifier,
        } : null);
      }
      review.start(source);
    },
    accepted: () => {
      setPanelData(scopedIteration ? {
        current_iteration_id: data?.current_iteration_id,
        expected_iteration_revision: panelData?.expected_iteration_revision,
        workspace_id: data?.workspace_id,
        project_id: panelData?.project_id,
      } : null);
      review.accepted();
    },
  };
  const effectiveData = sourceContextData
    ? { ...(panelData ?? {}), ...sourceContextData }
    : panelData;

  const switchTo = (next: CreateMode) => (carry?: Record<string, unknown> | null) => {
    if (scopedIteration) return;
    setLastMode(next);
    setPanelData(carry ?? null);
    setMode(next);
  };

  const className = cn(
    manualDialogContentClass(isExpanded, needsAssistSpace),
    sourceContextExpanded && "!h-5/6",
    review.active && !isExpanded && "sm:!max-w-[min(56rem,calc(100vw-1.5rem))] !h-[min(36rem,85dvh)] max-sm:!h-[85dvh]",
  );

  return (
    <Dialog open onOpenChange={(v) => { if (!v) review.close(); }}>
      <DialogContent
        finalFocus={false}
        showCloseButton={false}
        showMaximizeButton={false}
        maximized={isExpanded}
        onMaximizedChange={setIsExpanded}
        className={className}
        onKeyDown={(event) => {
          if (!review.active || event.defaultPrevented || event.repeat || isImeComposing(event.nativeEvent)
            || !event.currentTarget.contains(event.target as Node)) return;
          const shortcut = getShortcut("send");
          if (isPlainShortcut(shortcut, "Enter") || !shortcutMatchesEvent(shortcut, event.nativeEvent)) return;
          event.preventDefault();
          event.currentTarget.querySelector<HTMLButtonElement>('[data-testid="review-submit"]')?.click();
        }}
      >
        {review.mode === "agent" && !scopedIteration ? (
          <AgentCreatePanel
            key={review.generation}
            review={reviewProps}
            onClose={review.close}
            onSwitchMode={switchTo("manual")}
            data={effectiveData}
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            onNeedsSpace={() => setNeedsAssistSpace(true)}
          />
        ) : (
          <ManualCreatePanel
            key={review.generation}
            review={reviewProps}
            onClose={review.close}
            onSwitchMode={scopedIteration ? undefined : switchTo("agent")}
            data={effectiveData}
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            onNeedsSpace={() => setNeedsAssistSpace(true)}
          />
        )}
        {review.confirmation}
      </DialogContent>
    </Dialog>
  );
}
