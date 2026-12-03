import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { personalWorkDraftRevision, subscribePersonalWorkDrafts, readPersonalWorkRevisions, consumePersonalWorkTransfer, useCollaborationScope, personalWorkSourceOptions, collaborationIssueOptions, type PersonalWorkTransfer } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@multica/ui/components/ui/dialog";
import { useT } from "../i18n";

export class PersonalWorkDraftConflict extends Error {
  constructor(readonly local: string, readonly saved: string) { super("personal_work_draft_conflict"); }
}

type Revision = Extract<PersonalWorkTransfer, { kind: "revision" }>;
export function PersonalWorkRevision({ workspaceId, issueId, busy, readDraft, append }: { workspaceId: string; issueId: string; busy: boolean; readDraft: () => string; append: (text: string, transferId: string) => boolean }) {
  const { t } = useT("collaboration");
  const scope = useCollaborationScope();
  const client = useQueryClient();
  useSyncExternalStore(subscribePersonalWorkDrafts, personalWorkDraftRevision, () => 0);
  const source = useQuery(personalWorkSourceOptions(client, scope, workspaceId, issueId));
  let proposals: Revision[] = [];
  try { proposals = readPersonalWorkRevisions(scope, { workspaceId, issueId }); } catch { /* Unreadable drafts never authorize an append. */ }
  const proposal = proposals.find((item) => item.scope.issueId === source.data?.collaboration_issue_id);
  const [preview, setPreview] = useState<{ proposal: Revision; original: string } | null>(null);
  const [applying, setApplying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [conflict, setConflict] = useState<PersonalWorkDraftConflict | null>(null);
  function reportError(error: unknown) { if (error instanceof PersonalWorkDraftConflict) setConflict(error); else setFailed(true); }
  if (!proposal || !source.data || source.error) return null;
  const livePreview = preview?.proposal.transferId === proposal.transferId ? preview : null;
  return <div className="p-3">
    <Button type="button" variant="outline" disabled={busy} onClick={() => { setFailed(false); try { setPreview({ proposal, original: readDraft() }); } catch (error) { reportError(error); } }}>{t(($) => $.personalWork.revisionTitle)}</Button>
    <Dialog open={livePreview !== null || conflict !== null} onOpenChange={(open) => { if (!open && !applying) { setPreview(null); setConflict(null); } }}>
      <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-xl" style={{ WebkitAppRegion: "no-drag" } as CSSProperties}>
        <DialogTitle className="shrink-0 pr-24">{t(($) => $.personalWork.revisionTitle)}</DialogTitle>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain">
        {livePreview?.original && <div><p className="text-caption text-muted-foreground">{t(($) => $.personalWork.existingDraft)}</p><p className="whitespace-pre-wrap break-words">{livePreview.original}</p></div>}
        <div><p className="text-caption text-muted-foreground">{t(($) => $.personalWork.incoming)}</p><p className="whitespace-pre-wrap break-words">{proposal.content}</p></div>
        <p className="text-caption text-muted-foreground">{t(($) => $.personalWork.sendLater)}</p>
        {conflict && <section className="space-y-2" role="alert"><p>{t(($) => $.personalWork.draftChanged)}</p><p className="text-caption">{t(($) => $.personalWork.existingDraft)}</p><pre className="whitespace-pre-wrap break-words">{conflict.saved}</pre><p className="text-caption">{t(($) => $.personalWork.incoming)}</p><pre className="whitespace-pre-wrap break-words">{conflict.local}</pre></section>}
        {failed && <p role="alert">{t(($) => $.personalWork.failed)}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border pt-4"><Button type="button" variant="outline" disabled={applying} onClick={() => { setPreview(null); setConflict(null); }}>{t(($) => $.personalWork.cancel)}</Button><Button type="button" disabled={busy || applying || conflict !== null} onClick={async () => {
          if (!livePreview) return;
          setApplying(true); setFailed(false);
          try {
            const currentText = readDraft();
            if (currentText !== livePreview.original) { setPreview({ proposal, original: currentText }); return; }
            const currentSource = await client.fetchQuery(personalWorkSourceOptions(client, scope, workspaceId, issueId));
            if (currentSource?.collaboration_issue_id !== proposal.scope.issueId) throw new Error("Source access changed");
            const issue = await client.fetchQuery(collaborationIssueOptions(client, scope, proposal.scope.issueId));
            const decision = issue.delivery?.latest?.decision;
            if (decision?.kind !== "returned" || decision.target_user_id !== scope.userId || `${decision.submission_id}:${decision.event_seq}` !== proposal.decisionId) throw new Error("Revision changed");
            if (readDraft() !== livePreview.original) { setPreview({ proposal, original: readDraft() }); return; }
            if (!readPersonalWorkRevisions(scope, { workspaceId, issueId }).some((entry) => entry.transferId === proposal.transferId)) { setPreview(null); return; }
            if (!append(proposal.content, proposal.transferId)) throw new Error("Comment editor is not ready");
            consumePersonalWorkTransfer(proposal);
            setPreview(null);
          } catch (error) { reportError(error); } finally { setApplying(false); }
        }}>{t(($) => $.personalWork.append)}</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
