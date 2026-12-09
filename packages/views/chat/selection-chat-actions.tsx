"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useChatStore } from "@multica/core/chat";
import { selectionChatSessionOptions } from "@multica/core/chat/selection-queries";
import { chatKeys } from "@multica/core/chat/queries";
import { useWorkspacePaths } from "@multica/core/paths";
import { isSelectionScopeCurrent, selectionSourceAccessOptions, useSelectionActionStore, type SelectionOperation } from "@multica/core/selection-actions";
import { Button } from "@multica/ui/components/ui/button";
import { SelectionExcerptPreview } from "../selection-actions/excerpt-preview";
import { useNavigation } from "../navigation";
import { useT } from "../i18n";
import { ChatInput } from "./components/chat-input";
import { AgentPicker } from "./components/new-chat-button";
import { useChatController } from "./components/use-chat-controller";
import { isFloatingChatRouteSuppressed } from "./floating-chat-visibility";

/** Hosted inside the shared action card; no second modal or global new-chat draft. */
export function SelectionChatActions({ operation, onClose, sourceBlocked = false }: {
  operation: SelectionOperation;
  onClose: () => void;
  sourceBlocked?: boolean;
}) {
  const { t } = useT("selection-actions");
  const navigation = useNavigation();
  const paths = useWorkspacePaths();
  const qc = useQueryClient();
  const c = useChatController({ isActive: false, selectionOperation: operation });
  const [target, setTarget] = useState(operation.action === "quote" ? operation.targetId ?? "" : "");
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = () => isSelectionScopeCurrent(operation.scope) && useSelectionActionStore.getState().operation?.id === operation.id;
  const openChat = (sessionId: string) => {
    if (!current()) return;
    const chat = useChatStore.getState();
    chat.setActiveSession(sessionId);
    if (!chat.floatingChatEnabled || isFloatingChatRouteSuppressed(navigation.pathname, paths.chat())) {
      navigation.push(`${paths.chat()}?session=${encodeURIComponent(sessionId)}`);
    } else chat.setOpen(true);
    onClose();
  };
  const append = async () => {
    if (sourceBlocked || !target || checking || !current()) return;
    setChecking(true); setFailed(false);
    try {
      if (!await qc.fetchQuery(selectionSourceAccessOptions(operation))) { setFailed(true); return; }
      const session = await qc.fetchQuery(selectionChatSessionOptions(operation.scope, target));
      if (!current()) return;
      if (!session || session.id !== target || session.workspace_id !== operation.scope.workspaceId || session.status === "archived") {
        setFailed(true); return;
      }
      if (!useSelectionActionStore.getState().update(operation.id, operation.scope, { targetId: session.id })) return;
      openChat(session.id);
    } catch { if (current()) setFailed(true); }
    finally { if (current()) setChecking(false); }
  };
  const unknown = operation.status === "unknown";
  const saved = operation.status === "saved";
  const locked = unknown || saved || operation.status === "submitting";
  const sessions = c.sessions.filter((session) => session.status !== "archived");

  return <div className="space-y-4" data-selection-action-popup>
    <SelectionExcerptPreview excerpt={operation.excerpt} />
    <p className="text-body text-muted-foreground">{t(($) => $.chat.privacy)}</p>
    {operation.action === "quote" ? <>
      <label className="flex flex-col gap-2 text-body">
        {t(($) => $.chat.choose_session)}
        <select aria-label={t(($) => $.chat.choose_session)} className="h-10 rounded-md border bg-background px-3" value={target} disabled={checking || locked}
          onChange={(event) => { setTarget(event.target.value); setFailed(false); }}>
          <option value="">{t(($) => $.chat.choose_session)}</option>
          {sessions.map((session) => <option key={session.id} value={session.id}>{session.title || session.id}</option>)}
        </select>
      </label>
      <Button disabled={sourceBlocked || !target || checking || locked || c.sessionsError} onClick={() => void append()}>
        {checking ? t(($) => $.chat.preparing) : t(($) => $.chat.append_draft)}
      </Button>
      {(failed || c.sessionsError) && <p role="alert" className="text-body text-destructive">{t(($) => $.chat.missing_session)}</p>}
      {saved && <p role="status" className="text-body">{t(($) => $.chat.draft_saved)}</p>}
    </> : <>
      <p className="text-body">{t(($) => $.chat.question_hint)}</p>
      {!operation.sessionId && <AgentPicker agents={c.availableAgents} userId={c.user?.id} currentAgentId={operation.targetId}
        onSelect={(agent) => { if (!locked && current()) useSelectionActionStore.getState().update(operation.id, operation.scope, { targetId: agent.id }); }}
        triggerRender={<Button variant="outline" disabled={locked} />} trigger={c.activeAgent?.name ?? t(($) => $.chat.choose_agent)} />}
      <ChatInput draftKeyOverride={operation.draftKey} editorKeyOverride={`selection-chat:${operation.id}`}
        disabled={sourceBlocked || locked || !c.activeAgent || c.isAgentArchived || c.isAgentAccessRevoked || !c.isAgentRuntimeBound}
        uploadEnabled={c.uploadEnabled && !locked} agentName={c.activeAgent?.name}
        onSend={async (...args) => {
          if (sourceBlocked || !current()) return false;
          setFailed(false);
          const accepted = await c.handleSend(...args);
          if (!current()) return false;
          if (accepted) {
            const sessionId = useSelectionActionStore.getState().operation?.sessionId;
            if (sessionId) openChat(sessionId);
          } else setFailed(true);
          return accepted;
        }} />
      {unknown && <p role="alert" className="text-body">{t(($) => $.chat.result_unknown)}</p>}
      {!unknown && failed && <p role="alert" className="text-body text-destructive">{operation.sessionId ? t(($) => $.chat.session_saved) : t(($) => $.chat.failed)}</p>}
      {saved && <p role="status" className="text-body">{operation.execution === "queued" ? t(($) => $.task.queued) : t(($) => $.task.accepted)}</p>}
      {(operation.sessionId || unknown) && <Button variant="outline" onClick={() => {
        if (operation.sessionId) openChat(operation.sessionId);
        else { void qc.invalidateQueries({ queryKey: chatKeys.sessions(operation.scope.workspaceId) }); navigation.push(paths.chat()); onClose(); }
      }}>{unknown ? t(($) => $.chat.check_result) : t(($) => $.chat.open_chat)}</Button>}
    </>}
  </div>;
}
