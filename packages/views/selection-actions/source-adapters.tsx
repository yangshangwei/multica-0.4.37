"use client";

import type { ReactNode } from "react";
import type { CollaborationComment } from "@multica/core/collaboration";
import { accountPath, paths, useCurrentWorkspace, useWorkspaceScope } from "@multica/core/paths";
import type { ChatMessage, TimelineEntry } from "@multica/core/types";
import { useT } from "../i18n";
import { SelectionSource } from "./selection-source";

function safeAccountLocator(input: Parameters<typeof accountPath>[0]): string | undefined {
  try {
    return accountPath(input);
  } catch {
    return undefined;
  }
}

export function IssueDescriptionSelectionSource({ issueId, issueIdentifier, canCapture, children }: {
  issueId: string;
  issueIdentifier?: string;
  canCapture: () => boolean;
  children: (actions: ReactNode) => ReactNode;
}) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  return <SelectionSource workspaceId={workspace?.id ?? null} inlineActions canCapture={canCapture} source={workspace ? {
    source: { kind: "issue_description", issueId },
    label: issueIdentifier ? `${t(($) => $.source.description)} · ${issueIdentifier}` : t(($) => $.source.description),
    locatorPath: `${paths.workspace(workspace.slug).issueDetail(issueId)}#description`,
    visibility: "workspace",
  } : null}>{children}</SelectionSource>;
}

export function CommentSelectionSource({ issueId, issueIdentifier, entry, children }: { issueId: string; issueIdentifier?: string; entry: TimelineEntry; children: ReactNode }) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  const eligible = entry.type === "comment" && (entry.comment_type ?? "comment") === "comment";
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace && eligible ? {
    source: { kind: "issue_comment", issueId, commentId: entry.id },
    label: issueIdentifier ? `${t(($) => $.source.comment)} · ${issueIdentifier}` : t(($) => $.source.comment),
    locatorPath: `${paths.workspace(workspace.slug).issueDetail(issueId)}#comment-${encodeURIComponent(entry.id)}`,
    visibility: "workspace",
  } : null}>{children}</SelectionSource>;
}

/** The same wrapper remains mounted as streamed content becomes a saved reply. */
export function ChatReplySelectionSource({ message, sessionTitle, children }: { message?: ChatMessage; sessionTitle?: string; children: ReactNode }) {
  const workspace = useCurrentWorkspace();
  const { t } = useT("selection-actions");
  const eligible = message?.role === "assistant" && !message.failure_reason && message.message_kind !== "no_response";
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace && message && eligible ? {
    source: { kind: "chat_reply", sessionId: message.chat_session_id, messageId: message.id },
    label: sessionTitle ? `${t(($) => $.source.reply)} · ${sessionTitle}` : t(($) => $.source.reply),
    locatorPath: paths.workspace(workspace.slug).chatSession(message.chat_session_id),
    visibility: "private_chat",
  } : null}>{children}</SelectionSource>;
}

export function CollaborationDescriptionSelectionSource({ issueId, issueTitle, children }: {
  issueId: string;
  issueTitle?: string;
  children: ReactNode;
}) {
  const workspace = useWorkspaceScope();
  const { t } = useT("selection-actions");
  const baseLabel = t(($) => $.source.collaboration_description);
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace ? {
    source: { kind: "collaboration_description", issueId },
    label: issueTitle ? `${baseLabel} · ${issueTitle}` : baseLabel,
    locatorPath: safeAccountLocator({ view: "participating", issueId, anchor: "description" }),
    visibility: "collaboration",
  } : null}>{children}</SelectionSource>;
}

export function CollaborationCommentSelectionSource({ issueId, issueTitle, comment, omitted = false, children }: {
  issueId: string;
  issueTitle?: string;
  comment: CollaborationComment;
  omitted?: boolean;
  children: ReactNode;
}) {
  const workspace = useWorkspaceScope();
  const { t } = useT("selection-actions");
  const eligible = comment.deleted_at === null && !omitted;
  const baseLabel = t(($) => $.source.collaboration_comment);
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace && eligible ? {
    source: { kind: "collaboration_comment", issueId, commentId: comment.id },
    label: issueTitle ? `${baseLabel} · ${issueTitle}` : baseLabel,
    locatorPath: safeAccountLocator({ view: "participating", issueId, commentId: comment.id }),
    visibility: "collaboration",
  } : null}>{children}</SelectionSource>;
}

export function CollaborationDeliverySelectionSource({ issueId, issueTitle, submissionId, children }: {
  issueId: string;
  issueTitle?: string;
  submissionId: string;
  children: ReactNode;
}) {
  const workspace = useWorkspaceScope();
  const { t } = useT("selection-actions");
  const baseLabel = t(($) => $.source.collaboration_delivery);
  return <SelectionSource workspaceId={workspace?.id ?? null} source={workspace ? {
    source: { kind: "collaboration_delivery", issueId, submissionId },
    label: issueTitle ? `${baseLabel} · ${issueTitle}` : baseLabel,
    locatorPath: safeAccountLocator({ view: "participating", issueId, submissionId }),
    visibility: "collaboration",
  } : null}>{children}</SelectionSource>;
}
