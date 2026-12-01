import { useSyncExternalStore } from "react";
import { z } from "zod";
import { parseCollaborationActionDraft } from "./action";
import { parseCollaborationCommentDraft } from "./comment";
import { parseCollaborationCommentChangeDraft } from "./comment-actions";
import { parseCollaborationDiscussionDraft } from "./discussion";
import { parseCollaborationMemoryDraft } from "./memory-actions";
import { collaborationDraftRevision, CollaborationDraftError, readCollaborationDrafts, subscribeCollaborationDrafts, type CollaborationDraft, type CollaborationDraftScope } from "./draft";
import type { StorageAdapter } from "../types/storage";

export function readCollaborationPendingDrafts(scope: CollaborationDraftScope, storage?: StorageAdapter) {
  const result = { actions: [] as CollaborationDraft[], comments: [] as CollaborationDraft[], commentChanges: [] as CollaborationDraft[], discussion: [] as CollaborationDraft[], execution: [] as CollaborationDraft[], memory: [] as CollaborationDraft[], error: false };
  try {
    for (const draft of readCollaborationDrafts(scope, storage)) {
      if (draft.kind === "comment") {
        parseCollaborationCommentDraft(draft);
        result.comments.push(draft);
        continue;
      }
      const domain = z.object({ domain: z.string().optional() }).safeParse(draft.payload);
      if (!domain.success) throw new CollaborationDraftError();
      switch (domain.data.domain) {
        case "comment_change": parseCollaborationCommentChangeDraft(draft); result.commentChanges.push(draft); break;
        case "discussion": parseCollaborationDiscussionDraft(draft); result.discussion.push(draft); break;
        case "execution_control":
        case "target_switch":
        case "target_resource":
        case "cancel_command": break; // Retained bytes are never replayed or allowed to lock human work.
        case "memory": parseCollaborationMemoryDraft(draft); result.memory.push(draft); break;
        case undefined:
          if (z.object({ action: z.literal("change_ai_policy") }).safeParse(draft.payload).success) break;
          parseCollaborationActionDraft(draft); result.actions.push(draft); break;
        default: throw new CollaborationDraftError();
      }
    }
  } catch {
    // A corrupt/unknown saved write must not disappear and unlock a replacement.
    result.error = true;
  }
  return result;
}

export function useCollaborationPendingDrafts(scope: CollaborationDraftScope) {
  useSyncExternalStore(subscribeCollaborationDrafts, collaborationDraftRevision, () => 0);
  return readCollaborationPendingDrafts(scope);
}
