import { invalidateCollaborationSourceViews } from "./invalidation";
import { z } from "zod";
import type { QueryClient } from "@tanstack/react-query";
import type { StorageAdapter } from "../types/storage";
import { ApiError, getApi } from "../api";
import { CollaborationCommentInputSchema, matchesCollaborationCommentAttachments, type CollaborationMentionTargets } from "./content-schema";
import { collaborationKeys, CollaborationUnavailableError, isCollaborationDenied, protectCollaborationRead, type CollaborationScope } from "./access";
import { clearCollaborationDrafts, removeCollaborationDraft, saveCollaborationDraft, type CollaborationDraft } from "./draft";
import { finishCollaborationDeliveryDraft, readCollaborationDeliveryRecords } from "./delivery-draft";
import type { CollaborationIssue } from "./schema";

const payload = z.strictObject({ domain: z.literal("create_comment"), input: CollaborationCommentInputSchema, deliveryDraftId: z.uuid().optional() });
export function parseCollaborationCommentDraft(draft: CollaborationDraft) {
  const parsed = payload.safeParse(draft.payload);
  if (draft.kind !== "comment" || !parsed.success) throw new CollaborationUnavailableError();
  return parsed.data.input;
}
export function prepareCollaborationComment(scope: CollaborationScope, issue: CollaborationIssue, requestId: string, content: string,
  attachments?: { draftId?: string; attachmentIds: string[]; informationRequestId?: string | null }, parentId: string | null = null): CollaborationDraft {
  if (issue.human_delivery_version !== 1 || !issue.capabilities.comment || !z.uuid().safeParse(requestId).success) throw new CollaborationUnavailableError();
  const input = CollaborationCommentInputSchema.parse({ content, parent_id: parentId, suppressed_target_ids: [], target_versions: [],
    ...(attachments?.informationRequestId != null ? { information_request_id: attachments.informationRequestId } : {}),
    ...(attachments?.attachmentIds.length ? { ...(attachments.draftId ? { draft_id: attachments.draftId } : {}), attachment_ids: attachments.attachmentIds } : {}),
    expected_lifecycle_epoch: issue.lifecycle_epoch, expected_participant_epoch: issue.write_context?.participant_epoch ?? null,
    expected_account_epoch: issue.write_context?.account_epoch ?? null,
  });
  return { scope: { server: scope.server, userId: scope.userId, issueId: issue.id }, requestId, kind: "comment",
    payload: payload.parse({ domain: "create_comment", input, ...(attachments?.draftId ? { deliveryDraftId: attachments.draftId } : {}) }), createdAt: Date.now() };
}
export async function executeCollaborationComment(client: QueryClient, scope: CollaborationScope, source: CollaborationDraft, recovery = false, storage?: StorageAdapter) {
  const parsed = payload.parse(source.payload);
  parseCollaborationCommentDraft(source);
  // Validation must not reorder, trim or strip an already frozen request.
  const input = (source.payload as { input: typeof parsed.input }).input;
  const draft = { ...source, scope: { ...source.scope } };
  if (draft.scope.server !== scope.server || draft.scope.userId !== scope.userId) throw new CollaborationUnavailableError();
  try {
    const receipt = await protectCollaborationRead(client, scope, draft.scope.issueId, async () => {
      saveCollaborationDraft(draft, storage);
      let result;
      try {
        result = recovery ? await getApi().getCollaborationCommentOperation(draft.scope.issueId, draft.requestId) : await getApi().createCollaborationComment(draft.scope.issueId, draft.requestId, input);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 404 || error.isStaleAuthResponse ||
          !z.object({ code: z.literal("information_request_not_found") }).safeParse(error.body).success) throw error;
        // A missing question does not revoke the task or unrelated drafts.
        await getApi().getCollaborationIssue(draft.scope.issueId);
        throw new CollaborationUnavailableError();
      }
      return result && (result.status === 410 && result.code === "collaboration_ai_removed" ||
        matchesCollaborationCommentAttachments(result, input.attachment_ids) &&
        (input.information_request_id == null || "information_request_id" in result && result.information_request_id === input.information_request_id)) ? result : null;
    });
    const deliveryDraftId = parsed.deliveryDraftId ?? input.draft_id;
    if (receipt.status >= 200 && receipt.status < 300 && deliveryDraftId) {
      const delivery = readCollaborationDeliveryRecords(draft.scope, storage).find((record) => record.draftId === deliveryDraftId &&
        record.scope.context.kind === "issue" && record.scope.context.issueId === draft.scope.issueId.toLowerCase());
      if (delivery) finishCollaborationDeliveryDraft(delivery.scope, deliveryDraftId, storage);
    }
    removeCollaborationDraft(draft, storage);
    invalidateCollaborationSourceViews(client, scope, draft.scope.issueId);
    void client.invalidateQueries({ queryKey: collaborationKeys.issue(scope, draft.scope.issueId) });
    return receipt;
  } catch (error) { if (isCollaborationDenied(error)) clearCollaborationDrafts(storage, draft.scope); throw error; }
}

/** Suggestions come only from this issue's authorized projection. */
export function collaborationMentionMarkdown(kind: "member" | "all", id: string, name: string, source: CollaborationMentionTargets): string {
  if (kind === "all") {
    if (id !== "all") throw new CollaborationUnavailableError();
    return "[@all](mention://all/all)";
  }
  const allowed = source.participants.some((account) => account.user_id === id);
  if (!allowed || !z.uuid().safeParse(id).success) throw new CollaborationUnavailableError();
  const label = name.replace(/[\\[\]\r\n]/g, " ");
  return `[@${label}](mention://${kind}/${id})`;
}
