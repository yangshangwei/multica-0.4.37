"use client";

import type { ReactNode } from "react";
import { paths, useCurrentWorkspace } from "@multica/core/paths";
import type { ChatMessage, TimelineEntry } from "@multica/core/types";
import { useT } from "../i18n";
import { SelectionSource } from "./selection-source";

export function IssueDescriptionSelectionSource({ issueId, canCapture, children }: {
  issueId: string;
  canCapture: () => boolean;
  children: (actions: ReactNode) => ReactNode;
}) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  return <SelectionSource workspaceId={workspace?.id ?? null} inlineActions canCapture={canCapture} source={workspace ? {
    source: { kind: "issue_description", issueId },
    label: `${t(($) => $.source.description)} · ${issueId}`,
    locatorPath: `${paths.workspace(workspace.slug).issueDetail(issueId)}#description`,
    visibility: "workspace",
  } : null}>{children}</SelectionSource>;
}

export function CommentSelectionSource({ issueId, entry, children }: { issueId: string; entry: TimelineEntry; children: ReactNode }) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  const eligible = entry.type === "comment" && (entry.comment_type ?? "comment") === "comment";
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace && eligible ? {
    source: { kind: "issue_comment", issueId, commentId: entry.id },
    label: `${t(($) => $.source.comment)} · ${entry.id}`,
    locatorPath: `${paths.workspace(workspace.slug).issueDetail(issueId)}#comment-${encodeURIComponent(entry.id)}`,
    visibility: "workspace",
  } : null}>{children}</SelectionSource>;
}

/** The same wrapper remains mounted as streamed content becomes a saved reply. */
export function ChatReplySelectionSource({ message, children }: { message?: ChatMessage; children: ReactNode }) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  const eligible = message?.role === "assistant" && !message.failure_reason && message.message_kind !== "no_response";
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace && message && eligible ? {
    source: { kind: "chat_reply", sessionId: message.chat_session_id, messageId: message.id },
    label: `${t(($) => $.source.reply)} · ${message.id}`,
    locatorPath: paths.workspace(workspace.slug).chatSession(message.chat_session_id),
    visibility: "private_chat",
  } : null}>{children}</SelectionSource>;
}
