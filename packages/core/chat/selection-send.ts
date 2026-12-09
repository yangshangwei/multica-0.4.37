import { api, ApiError, WriteResponseUnconfirmedError } from "../api";
import type { ChatSession, SendChatMessageResponse } from "../types";
import { composeSelectionContent, isSelectionScopeCurrent, useSelectionActionStore, type SelectionOperation } from "../selection-actions";

/** A definite rejection can be corrected; an ambiguous non-idempotent write cannot be replayed. */
export function isSelectionChatRejection(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 &&
    error.status !== 408 && error.status !== 499;
}

/** Uses the canonical chat endpoints; the operation only owns recovery and identity fences. */
export async function sendSelectionQuestion(input: {
  operation: SelectionOperation;
  agentId: string;
  question: string;
  title: string;
  attachmentIds?: string[];
  onSession: (session: ChatSession) => void;
  verifySession: (sessionId: string) => Promise<ChatSession | null>;
}): Promise<{ sessionId: string; content: string; result: SendChatMessageResponse } | null> {
  const { operation, agentId } = input;
  const state = useSelectionActionStore.getState();
  if (operation.action !== "ask" || !input.question.trim() || !isSelectionScopeCurrent(operation.scope) ||
    state.operation?.id !== operation.id || state.operation.targetId !== agentId) return null;
  if (!state.beginSubmission(operation.id, operation.scope)) return null;
  const request = { workspaceId: operation.scope.workspaceId, sessionScope: api.getSessionScope(), requireValidResult: true };
  let sessionId = state.operation?.sessionId;
  let phase: "lookup" | "create" | "send" = sessionId ? "lookup" : "create";
  const current = () => isSelectionScopeCurrent(operation.scope) && api.getSessionScope() === request.sessionScope &&
    useSelectionActionStore.getState().operation?.id === operation.id;
  try {
    if (sessionId) {
      const session = await input.verifySession(sessionId);
      if (!current()) return null;
      if (!session || session.id !== sessionId || session.workspace_id !== request.workspaceId || session.agent_id !== agentId || session.status === "archived") {
        useSelectionActionStore.getState().finishSubmission(operation.id, operation.scope, { status: "draft", execution: "blocked" });
        return null;
      }
    } else {
      const session = await api.createChatSession({ agent_id: agentId, title: input.title, project_id: null }, undefined, request);
      if (!current()) return null;
      sessionId = session.id;
      // Bind before the first message: a rejected/unknown send must never create a second session.
      useSelectionActionStore.getState().update(operation.id, operation.scope, { sessionId });
      input.onSession(session);
    }
    if (!current()) return null;
    phase = "send";
    const content = composeSelectionContent(operation.excerpt, input.question);
    const result = await api.sendChatMessage(sessionId, content, input.attachmentIds, request);
    if (!current()) return null;
    return { sessionId, content, result };
  } catch (error) {
    if (!current()) return null;
    if (phase === "create" && error instanceof WriteResponseUnconfirmedError && error.entityId) {
      sessionId = error.entityId;
    }
    useSelectionActionStore.getState().finishSubmission(operation.id, operation.scope, {
      status: phase === "lookup" || isSelectionChatRejection(error) ? "draft" : "unknown",
      execution: phase === "lookup" || isSelectionChatRejection(error) ? "blocked" : "unconfirmed",
      ...(sessionId ? { sessionId } : {}),
      ...(phase === "send" && error instanceof WriteResponseUnconfirmedError ? { messageId: error.entityId, taskId: error.taskId } : {}),
    });
    return null;
  }
}
