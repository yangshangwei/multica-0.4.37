import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { collaborationCommentOptions, collaborationKeys, collaborationMentionMarkdown, collaborationMentionTargetsOptions, executeCollaborationComment,
  parseCollaborationCommentDraft, prepareCollaborationComment, CollaborationUnavailableError, useCollaborationPendingDrafts, useCollaborationDeliveryForm,
  type CollaborationComment, type CollaborationDraft, type CollaborationIssue, type CollaborationScope } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Textarea } from "@multica/ui/components/ui/textarea";
import { AtSign, Paperclip } from "lucide-react";
import { useT } from "../i18n";
import { CollaborationQueryState } from "./query-state";
import { CollaborationAttachmentPicker } from "./attachment-picker";
import { recoverFocus } from "./focus";
import { collaborationCommentAuthor } from "./comment-author";

type MentionQuery = { content: string; start: number; end: number; query: string };

function mentionQuery(input: HTMLTextAreaElement): MentionQuery | null {
  if (input.selectionStart !== input.selectionEnd) return null;
  const beforeCaret = input.value.slice(0, input.selectionStart);
  // A word boundary avoids emails and existing Markdown mention labels.
  const match = /(?:^|[\s\p{Script=Han}（(，。！？：；、])@([^\s@[\](){}<>，。！？：；、]*)$/u.exec(beforeCaret);
  if (!match) return null;
  const query = match[1]!;
  return { content: input.value, start: input.selectionStart - query.length - 1, end: input.selectionStart, query };
}

export function CollaborationCommentComposer({ scope, issue, replyTo = null, informationRequestId = null, autoFocus = false, allowNewReplies = true, onCancelReply, onSent }: {
  scope: CollaborationScope; issue: CollaborationIssue; replyTo?: CollaborationComment | null; informationRequestId?: string | null; autoFocus?: boolean; allowNewReplies?: boolean; onCancelReply?: () => void; onSent?: () => void;
}) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const fieldId = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const mentionContainer = useRef<HTMLDivElement>(null);
  const selectedParentId = replyTo?.issue_id === issue.id && (replyTo.information_request_id ?? null) === informationRequestId ? replyTo.id : null;
  const selectedParent = useRef<string | null>(null);
  const delivery = useCollaborationDeliveryForm({ server: scope.server, userId: scope.userId, context: { kind: "issue", issueId: issue.id, sourceWorkspaceId: issue.source_workspace.id } }, "comment", { informationRequestId });
  const parentId = selectedParentId ?? delivery.form.parentCommentId ?? null;
  const parent = useQuery({ ...collaborationCommentOptions(client, scope, issue.id, parentId ?? ""), enabled: parentId !== null && selectedParentId === null && issue.capabilities.comment === true });
  const parentMismatch = parent.data !== undefined && (parent.data.information_request_id ?? null) !== informationRequestId;
  const parentUnavailable = parentId !== null && selectedParentId === null && (!parent.data || !!parent.error || parentMismatch);
  const parentAuthor = collaborationCommentAuthor(selectedParentId ? replyTo : parentMismatch ? undefined : parent.data, { agent: t(($) => $.execution.agent), unknownAuthor: t(($) => $.detail.unknownAuthor) });
  useEffect(() => {
    if (selectedParentId && selectedParent.current !== selectedParentId) delivery.update({ parentCommentId: selectedParentId });
    selectedParent.current = selectedParentId;
  }, [selectedParentId, delivery]);
  useEffect(() => { if (selectedParentId || autoFocus) { textarea.current?.focus({ preventScroll: true }); textarea.current?.scrollIntoView?.({ block: "nearest" }); } }, [selectedParentId, autoFocus]);
  const content = delivery.form.content;
  const [uploading, setUploading] = useState(false);
  const [mentionsOpen, setMentionsOpen] = useState(false);
  const [mention, setMention] = useState<MentionQuery | null>(null);
  const [selectedMention, setSelectedMention] = useState<string | null>(null);
  const composing = useRef(false);
  const activeOption = useRef<HTMLButtonElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const dismissedSelection = useRef<{ content: string; start: number; end: number } | null>(null);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  useEffect(() => {
    if (delivery.form.selectedAttachmentIds.length > 0 || delivery.uploads.length > 0 || delivery.error || uploading) setAttachmentsOpen(true);
  }, [delivery.form.selectedAttachmentIds.length, delivery.uploads.length, delivery.error, uploading]);
  const submitting = useRef(false);
  const mentions = useQuery({ ...collaborationMentionTargetsOptions(client, scope, issue.id), enabled: issue.capabilities.comment === true });
  const drafts = useCollaborationPendingDrafts({ ...scope, issueId: issue.id });
  const pendingComments = drafts.comments.filter((draft) => (parseCollaborationCommentDraft(draft).information_request_id ?? null) === informationRequestId);
  const send = useMutation({ mutationKey: [...collaborationKeys.issue(scope, issue.id), "comment-send"], retry: false, networkMode: "always",
    mutationFn: ({ draft, recovery }: { draft: CollaborationDraft; recovery: boolean }) => executeCollaborationComment(client, scope, draft, recovery),
    onSuccess: (receipt) => { if (receipt.status >= 200 && receipt.status < 300) onSent?.(); } });
  const locked = !allowNewReplies || send.isPending || pendingComments.length > 0 || drafts.error || uploading || delivery.uploads.length > 0 || Boolean(delivery.error);
  const activeMention = !locked && mention?.content === content ? mention : null;
  const mentionOptions = mentions.data ? [
    { id: "all", kind: "all" as const, name: "all", label: t(($) => $.composer.mentionAll) },
    ...mentions.data.participants.map((person) => ({ id: person.user_id, kind: "member" as const, name: person.name, label: person.name })),
  ].filter((option) => !activeMention || option.label.toLocaleLowerCase().includes(activeMention.query.toLocaleLowerCase())) : [];
  const activeIndex = Math.max(0, mentionOptions.findIndex((option) => option.id === selectedMention));
  const activeId = mentionOptions[activeIndex]?.id;
  const suggestionsOpen = activeMention !== null || mentionsOpen;
  const dismissMention = useCallback(() => {
    const input = textarea.current;
    if (input) dismissedSelection.current = { content: input.value, start: input.selectionStart, end: input.selectionEnd };
    setMention(null);
  }, []);
  useEffect(() => { if (activeMention) activeOption.current?.scrollIntoView?.({ block: "nearest" }); }, [activeMention, activeId]);
  useEffect(() => {
    if (!activeMention) return;
    function onOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !mentionContainer.current?.contains(event.target)) dismissMention();
    }
    // Close after the click action, so collapsing the list cannot move a
    // toolbar or Send button between pointerdown and pointerup.
    document.addEventListener("click", onOutsideClick);
    return () => document.removeEventListener("click", onOutsideClick);
  }, [activeMention, dismissMention]);
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    textarea.current?.focus({ preventScroll: true });
    textarea.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [content]);
  function change(next: string) { delivery.update({ content: next }); send.reset(); }
  function updateMention(input: HTMLTextAreaElement) {
    if (composing.current) return;
    const dismissed = dismissedSelection.current;
    if (dismissed?.content === input.value && dismissed.start === input.selectionStart && dismissed.end === input.selectionEnd) return;
    dismissedSelection.current = null;
    const next = mentionQuery(input);
    setMention((previous) => {
      if (previous?.content === next?.content && previous?.end === next?.end) return previous;
      return next;
    });
    if (mention?.query !== next?.query || mention?.start !== next?.start) setSelectedMention(null);
    if (next) setMentionsOpen(false);
  }
  function chooseMention(option: (typeof mentionOptions)[number]) {
    if (locked || !mentions.data) return;
    const markdown = collaborationMentionMarkdown(option.kind, option.id, option.name, mentions.data);
    if (!activeMention) {
      change(`${content}${content ? " " : ""}${markdown}`);
      return;
    }
    const prefix = content.slice(0, activeMention.start) + markdown + " ";
    pendingCaret.current = prefix.length;
    change(prefix + content.slice(activeMention.end));
    setMention(null);
  }
  async function publish() {
    if (locked || parentUnavailable || !content.trim() || submitting.current) return;
    submitting.current = true;
    try {
      const draft = prepareCollaborationComment(scope, issue, crypto.randomUUID(), content,
        { draftId: delivery.form.draftId, attachmentIds: [...delivery.form.selectedAttachmentIds], informationRequestId }, parentId);
      await send.mutateAsync({ draft, recovery: false });
    } catch { /* Original request recovery remains visible. */ }
    finally { submitting.current = false; }
  }
  if (issue.capabilities.comment !== true || issue.human_delivery_version !== 1) return null;
  const inlineReply = selectedParentId !== null && !informationRequestId;
  return <form aria-label={t(($) => $.detail.comments)} className={inlineReply ? "min-w-0 space-y-2" : "min-w-0 space-y-4"} onSubmit={(event) => { event.preventDefault(); void publish(); }}>
    <label htmlFor={fieldId} className={inlineReply ? "sr-only" : "block text-body font-medium"}>{informationRequestId ? t(($) => $.information.threads.replyLabel) : t(($) => $.composer.label)}</label>
    {informationRequestId && <p id={`${fieldId}-information-hint`} className="text-caption text-muted-foreground">{t(($) => $.information.threads.replyHint)}</p>}
    {parentId && <div className="flex min-w-0 flex-wrap items-center gap-3 text-caption text-muted-foreground"><span className="min-w-0 [overflow-wrap:anywhere]">{t(($) => $.commentActions.replyingTo, { name: parentAuthor.name })}</span>
      {parentAuthor.agentLabel && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5">{parentAuthor.agentLabel}</span>}
      <Button type="button" variant="ghost" size="sm" disabled={locked} className="pointer-coarse:min-h-11" onClick={() => { delivery.update({ parentCommentId: null }); onCancelReply?.(); recoverFocus(() => textarea.current); }}>{t(($) => $.commentActions.cancelReply)}</Button></div>}
    {parent.error && <CollaborationQueryState error={parent.error} retry={() => void parent.refetch()} />}
    {parentMismatch && <CollaborationQueryState error={new CollaborationUnavailableError()} />}
    <div ref={mentionContainer}>
    <Textarea ref={textarea} id={fieldId} placeholder={t(($) => $.composer.placeholder)} value={content} disabled={locked}
      aria-describedby={informationRequestId ? `${fieldId}-information-hint` : undefined}
      aria-autocomplete="list" aria-haspopup="listbox" aria-controls={activeMention ? `${fieldId}-mention-options` : undefined}
      aria-activedescendant={activeMention && activeId ? `${fieldId}-mention-${activeId}` : undefined}
      onChange={(event) => { change(event.target.value); updateMention(event.target); }}
      onSelect={(event) => { if (document.activeElement === event.currentTarget) updateMention(event.currentTarget); }}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={(event) => { composing.current = false; updateMention(event.currentTarget); }}
      onKeyDown={(event) => {
        if (!activeMention || composing.current || event.nativeEvent.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dismissMention(); }
        else if (event.key === "Tab") dismissMention();
        else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && mentionOptions.length > 0) {
          event.preventDefault();
          const offset = event.key === "ArrowDown" ? 1 : -1;
          setSelectedMention(mentionOptions[(activeIndex + offset + mentionOptions.length) % mentionOptions.length]!.id);
        } else if (event.key === "Enter" && mentionOptions[activeIndex]) {
          event.preventDefault();
          chooseMention(mentionOptions[activeIndex]);
        }
      }} className={inlineReply ? "min-h-20" : "min-h-28"} />
    <div id={`${fieldId}-mentions`} hidden={!suggestionsOpen} className={activeMention ? "mt-2 max-h-60 w-full overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground" : "mt-3 space-y-3"}>
      {mentions.isPending && <p role="status" className="text-caption text-muted-foreground">{t(($) => $.page.loading)}</p>}
      {mentions.data && <div id={`${fieldId}-mention-options`} role={activeMention ? "listbox" : "group"} aria-label={t(($) => $.composer.mentions)} className={activeMention ? "flex min-w-0 flex-col" : "flex min-w-0 flex-wrap gap-2"}>
        {mentionOptions.map((option) => <Button key={option.id} ref={activeMention && option.id === activeId ? activeOption : undefined}
          id={`${fieldId}-mention-${option.id}`} type="button" size="sm" variant="ghost" disabled={locked}
          role={activeMention ? "option" : undefined} aria-selected={activeMention ? option.id === activeId : undefined} tabIndex={activeMention || !mentionsOpen ? -1 : undefined}
          className="h-auto min-h-8 justify-start whitespace-normal text-left [overflow-wrap:anywhere] aria-selected:bg-accent aria-selected:font-semibold aria-selected:text-accent-foreground pointer-coarse:min-h-11"
          onPointerDown={(event) => { if (activeMention) event.preventDefault(); }}
          onClick={() => chooseMention(option)}>{option.label}</Button>)}
      </div>}
      {mentions.data && mentionOptions.length === 0 && <p role="status" className="px-2 py-1 text-caption text-muted-foreground">{t(($) => $.composer.noMentions)}</p>}
      {mentions.error && <CollaborationQueryState error={mentions.error} retry={() => void mentions.refetch()} />}
    </div>
    </div>
    <div id={`${fieldId}-attachments`} hidden={!attachmentsOpen}>
      <CollaborationAttachmentPicker scope={scope} form={delivery.form} update={delivery.update} uploads={delivery.uploads} onBusyChange={setUploading}
        disabled={!allowNewReplies || send.isPending || pendingComments.length > 0 || drafts.error || Boolean(delivery.error)} />
    </div>
    {Boolean(delivery.error) && <p role="alert">{t(($) => $.workflow.storageError)}</p>}
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap gap-1">
        <Button type="button" variant="ghost" size="sm" aria-expanded={suggestionsOpen} aria-controls={`${fieldId}-mentions`} disabled={!allowNewReplies} onClick={() => { setMention(null); setMentionsOpen((open) => !open); }} className="pointer-coarse:min-h-11"><AtSign className="size-4" aria-hidden="true" />{t(($) => $.composer.mention)}</Button>
        <Button type="button" variant="ghost" size="sm" aria-expanded={attachmentsOpen} aria-controls={`${fieldId}-attachments`} disabled={!allowNewReplies || uploading} onClick={() => setAttachmentsOpen((open) => !open)} className="pointer-coarse:min-h-11"><Paperclip className="size-4" aria-hidden="true" />{t(($) => $.attachments.title)}</Button>
      </div>
      <Button type="submit" disabled={locked || parentUnavailable || !content.trim()} className="pointer-coarse:min-h-11">{t(($) => $.composer.send)}</Button>
    </div>
    {send.error && <CollaborationQueryState error={send.error} />}
    {drafts.error && <p role="alert">{t(($) => $.workflow.storageError)}</p>}
    {send.isPending && <p role="status">{t(($) => $.workflow.pending)}</p>}
    {send.data && <p role="status">{send.data.status < 300 ? t(($) => $.composer.sent) : t(($) => $.workflow.refused)}</p>}
    {!send.isPending && pendingComments.map((draft) => <div key={draft.requestId} className="space-y-2"><p role="status">{t(($) => $.workflow.unknown)}</p>
      <Button type="button" variant="outline" className="pointer-coarse:min-h-11" disabled={drafts.error} onClick={() => send.mutate({ draft, recovery: true })}>{t(($) => $.workflow.recover)}</Button>
      <Button type="button" variant="outline" className="pointer-coarse:min-h-11" disabled={drafts.error} onClick={() => send.mutate({ draft, recovery: false })}>{t(($) => $.workflow.retryOriginal)}</Button>
    </div>)}
  </form>;
}
