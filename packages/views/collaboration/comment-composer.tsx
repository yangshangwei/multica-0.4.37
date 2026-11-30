import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collaborationCommentOptions, collaborationKeys, collaborationMentionMarkdown, collaborationMentionTargetsOptions, executeCollaborationComment,
  prepareCollaborationComment, useCollaborationPendingDrafts, useCollaborationDeliveryForm,
  type CollaborationComment, type CollaborationDraft, type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Textarea } from "@multica/ui/components/ui/textarea";
import { AtSign, Paperclip } from "lucide-react";
import { useT } from "../i18n";
import { CollaborationQueryState } from "./query-state";
import { CollaborationAttachmentPicker } from "./attachment-picker";
import { recoverFocus } from "./focus";
import { collaborationCommentAuthor } from "./comment-author";

export function CollaborationCommentComposer({ scope, issue, replyTo = null, onCancelReply, onSent }: {
  scope: CollaborationScope; issue: CollaborationIssue; replyTo?: CollaborationComment | null; onCancelReply?: () => void; onSent?: () => void;
}) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const fieldId = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const selectedParentId = replyTo?.issue_id === issue.id ? replyTo.id : null;
  const selectedParent = useRef<string | null>(null);
  const delivery = useCollaborationDeliveryForm({ server: scope.server, userId: scope.userId, context: { kind: "issue", issueId: issue.id, sourceWorkspaceId: issue.source_workspace.id } }, "comment");
  const parentId = selectedParentId ?? delivery.form.parentCommentId ?? null;
  const parent = useQuery({ ...collaborationCommentOptions(client, scope, issue.id, parentId ?? ""), enabled: parentId !== null && selectedParentId === null && issue.capabilities.comment === true });
  const parentAuthor = collaborationCommentAuthor(selectedParentId ? replyTo : parent.data, { agent: t(($) => $.execution.agent), unknownAuthor: t(($) => $.detail.unknownAuthor) });
  useEffect(() => {
    if (selectedParentId && selectedParent.current !== selectedParentId) delivery.update({ parentCommentId: selectedParentId });
    selectedParent.current = selectedParentId;
  }, [selectedParentId, delivery]);
  useEffect(() => { if (parentId) { textarea.current?.focus(); textarea.current?.scrollIntoView?.({ block: "nearest" }); } }, [parentId]);
  const content = delivery.form.content;
  const [uploading, setUploading] = useState(false);
  const [mentionsOpen, setMentionsOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  useEffect(() => {
    if (delivery.form.selectedAttachmentIds.length > 0 || delivery.uploads.length > 0 || delivery.error || uploading) setAttachmentsOpen(true);
  }, [delivery.form.selectedAttachmentIds.length, delivery.uploads.length, delivery.error, uploading]);
  const submitting = useRef(false);
  const mentions = useQuery({ ...collaborationMentionTargetsOptions(client, scope, issue.id), enabled: issue.capabilities.comment === true });
  const drafts = useCollaborationPendingDrafts({ ...scope, issueId: issue.id });
  const send = useMutation({ mutationKey: [...collaborationKeys.issue(scope, issue.id), "comment-send"], retry: false, networkMode: "always",
    mutationFn: ({ draft, recovery }: { draft: CollaborationDraft; recovery: boolean }) => executeCollaborationComment(client, scope, draft, recovery),
    onSuccess: (receipt) => { if (receipt.status >= 200 && receipt.status < 300) onSent?.(); } });
  const locked = send.isPending || drafts.comments.length > 0 || drafts.error || uploading || delivery.uploads.length > 0 || Boolean(delivery.error);
  function change(next: string) { delivery.update({ content: next }); send.reset(); }
  async function publish() {
    if (locked || !content.trim() || submitting.current) return;
    submitting.current = true;
    try {
      const draft = prepareCollaborationComment(scope, issue, crypto.randomUUID(), content,
        { draftId: delivery.form.draftId, attachmentIds: [...delivery.form.selectedAttachmentIds] }, parentId);
      await send.mutateAsync({ draft, recovery: false });
    } catch { /* Original request recovery remains visible. */ }
    finally { submitting.current = false; }
  }
  if (issue.capabilities.comment !== true || issue.human_delivery_version !== 1) return null;
  return <form aria-label={t(($) => $.detail.comments)} className="min-w-0 space-y-4" onSubmit={(event) => { event.preventDefault(); void publish(); }}>
    <label htmlFor={fieldId} className="block text-body font-medium">{t(($) => $.composer.label)}</label>
    {parentId && <div className="flex min-w-0 flex-wrap items-center gap-3 text-caption text-muted-foreground"><span className="min-w-0 [overflow-wrap:anywhere]">{t(($) => $.commentActions.replyingTo, { name: parentAuthor.name })}</span>
      {parentAuthor.agentLabel && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5">{parentAuthor.agentLabel}</span>}
      <Button type="button" variant="ghost" size="sm" disabled={locked} className="pointer-coarse:min-h-11" onClick={() => { delivery.update({ parentCommentId: null }); onCancelReply?.(); recoverFocus(() => textarea.current); }}>{t(($) => $.commentActions.cancelReply)}</Button></div>}
    {parent.error && <CollaborationQueryState error={parent.error} retry={() => void parent.refetch()} />}
    <Textarea ref={textarea} id={fieldId} placeholder={t(($) => $.composer.placeholder)} value={content} disabled={locked} onChange={(event) => change(event.target.value)} className="min-h-28" />
    <div id={`${fieldId}-mentions`} hidden={!mentionsOpen} className="space-y-3">
      {mentions.isPending && <p role="status" className="text-caption text-muted-foreground">{t(($) => $.page.loading)}</p>}
      {mentions.data && <div role="group" aria-label={t(($) => $.composer.mentions)} className="flex min-w-0 flex-wrap gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={locked} className="h-auto min-h-8 whitespace-normal [overflow-wrap:anywhere] pointer-coarse:min-h-11"
          onClick={() => change(`${content}${content ? " " : ""}${collaborationMentionMarkdown("all", "all", "all", mentions.data!)}`)}>{t(($) => $.composer.mentionAll)}</Button>
        {mentions.data.participants.map((person) => <Button key={person.user_id} type="button" size="sm" variant="ghost" disabled={locked} className="h-auto min-h-8 whitespace-normal [overflow-wrap:anywhere] pointer-coarse:min-h-11"
          onClick={() => change(`${content}${content ? " " : ""}${collaborationMentionMarkdown("member", person.user_id, person.name, mentions.data!)}`)}>{person.name}</Button>)}
      </div>}
      {mentions.error && <CollaborationQueryState error={mentions.error} retry={() => void mentions.refetch()} />}
    </div>
    <div id={`${fieldId}-attachments`} hidden={!attachmentsOpen}>
      <CollaborationAttachmentPicker scope={scope} form={delivery.form} update={delivery.update} uploads={delivery.uploads} onBusyChange={setUploading}
        disabled={send.isPending || drafts.comments.length > 0 || drafts.error || Boolean(delivery.error)} />
    </div>
    {Boolean(delivery.error) && <p role="alert">{t(($) => $.workflow.storageError)}</p>}
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap gap-1">
        <Button type="button" variant="ghost" size="sm" aria-expanded={mentionsOpen} aria-controls={`${fieldId}-mentions`} onClick={() => setMentionsOpen((open) => !open)} className="pointer-coarse:min-h-11"><AtSign className="size-4" aria-hidden="true" />{t(($) => $.composer.mention)}</Button>
        <Button type="button" variant="ghost" size="sm" aria-expanded={attachmentsOpen} aria-controls={`${fieldId}-attachments`} disabled={uploading} onClick={() => setAttachmentsOpen((open) => !open)} className="pointer-coarse:min-h-11"><Paperclip className="size-4" aria-hidden="true" />{t(($) => $.attachments.title)}</Button>
      </div>
      <Button type="submit" disabled={locked || !content.trim()} className="pointer-coarse:min-h-11">{t(($) => $.composer.send)}</Button>
    </div>
    {send.error && <CollaborationQueryState error={send.error} />}
    {drafts.error && <p role="alert">{t(($) => $.workflow.storageError)}</p>}
    {send.isPending && <p role="status">{t(($) => $.workflow.pending)}</p>}
    {send.data && <p role="status">{send.data.status < 300 ? t(($) => $.composer.sent) : t(($) => $.workflow.refused)}</p>}
    {!send.isPending && drafts.comments.map((draft) => <div key={draft.requestId} className="space-y-2"><p role="status">{t(($) => $.workflow.unknown)}</p>
      <Button type="button" variant="outline" className="pointer-coarse:min-h-11" disabled={drafts.error} onClick={() => send.mutate({ draft, recovery: true })}>{t(($) => $.workflow.recover)}</Button>
      <Button type="button" variant="outline" className="pointer-coarse:min-h-11" disabled={drafts.error} onClick={() => send.mutate({ draft, recovery: false })}>{t(($) => $.workflow.retryOriginal)}</Button>
    </div>)}
  </form>;
}
