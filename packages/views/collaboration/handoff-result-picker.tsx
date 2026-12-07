import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { appendMemoryWorkTransfer, collaborationMemoryOptions, isCollaborationScopeCurrent, personalWorkDraftRevision, personalWorkMaterialsOptions,
  personalWorkPlainText, prepareMemoryWorkTransfer, previewPersonalWorkAppend, readMemoryWorkTransfers, removePersonalWorkTransfer, subscribePersonalWorkDrafts,
  type CollaborationDeliveryForm, type CollaborationIssue, type CollaborationScope, type MemoryWorkTransfer } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Textarea } from "@multica/ui/components/ui/textarea";
import { usePopupVisibility } from "@multica/ui/components/ui/popup-visibility";
import { useT } from "../i18n";
import { KnowledgeSelect } from "./knowledge-controls";

export function HandoffResultPicker({ scope, issue, form, disabled }: { scope: CollaborationScope; issue: CollaborationIssue; form: CollaborationDeliveryForm; disabled: boolean }) {
  const { t } = useT("collaboration");
  const active = usePopupVisibility();
  useSyncExternalStore(subscribePersonalWorkDrafts, personalWorkDraftRevision, () => 0);
  const [open, setOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  let pending: MemoryWorkTransfer[] = [], failed = false;
  try { pending = readMemoryWorkTransfers({ ...scope, issueId: issue.id }); } catch { failed = true; }
  const proposal = pending.find((entry) => entry.transferId === pendingId) ?? pending[0];
  return <div className="min-w-0 space-y-3">
    {!open && !proposal && <Button type="button" variant="outline" disabled={disabled || failed} onClick={() => setOpen(true)}>{t(($) => $.delivery.fromMemory.open)}</Button>}
    {failed && <p role="alert">{t(($) => $.personalWork.storageError)}</p>}
    {proposal ? <HandoffResultMerge scope={scope} proposal={proposal} form={form} disabled={disabled} done={() => { setPendingId(null); setOpen(false); }} />
      : open && active && <HandoffSelection scope={scope} issue={issue} form={form} disabled={disabled} onCancel={() => setOpen(false)} onPending={(id) => setPendingId(id)} onApplied={() => setOpen(false)} />}
  </div>;
}

function MergePreview({ form, incoming }: { form: CollaborationDeliveryForm; incoming: { result: string; basis: string } }) {
  const { t } = useT("collaboration");
  const merged = form.personalWorkTransferIds && "transferId" in incoming && form.personalWorkTransferIds.includes(String(incoming.transferId))
    ? { result: form.content, basis: form.basis ?? "" } : previewPersonalWorkAppend({ result: form.content, basis: form.basis ?? "" }, incoming);
  return <div className="space-y-3"><div><h5 className="text-body font-medium">{t(($) => $.delivery.fromMemory.resultPreview)}</h5>
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-sans text-body [overflow-wrap:anywhere]">{merged.result}</pre></div>
    <div><h5 className="text-body font-medium">{t(($) => $.delivery.fromMemory.basisPreview)}</h5>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap font-sans text-body [overflow-wrap:anywhere]">{merged.basis}</pre></div></div>;
}

function HandoffResultMerge({ scope, proposal, form, disabled, done }: { scope: CollaborationScope; proposal: MemoryWorkTransfer; form: CollaborationDeliveryForm; disabled: boolean; done: () => void }) {
  const { t } = useT("collaboration");
  const [previewed, setPreviewed] = useState(form), [failed, setFailed] = useState(false), [changed, setChanged] = useState(false);
  return <section className="space-y-3 rounded-md border border-border p-4" aria-label={t(($) => $.delivery.fromMemory.resume)}>
    <p className="text-body font-medium">{t(($) => $.memory.title)} · {t(($) => $.knowledge.version, { version: proposal.version })}</p>
    <MergePreview form={previewed} incoming={proposal} />
    {changed && <p role="status">{t(($) => $.delivery.fromMemory.changed)}</p>}
    {failed && <p role="alert">{t(($) => $.personalWork.storageError)}</p>}
    <div className="flex flex-wrap gap-2"><Button type="button" disabled={disabled} onClick={() => {
      if (!isCollaborationScopeCurrent(scope)) return;
      if (form.draftId !== previewed.draftId) { setPreviewed(form); setChanged(true); return; }
      try { const result = appendMemoryWorkTransfer(proposal, previewed); if (result.state === "changed") { setPreviewed(result.form); setChanged(true); } else done(); }
      catch { setFailed(true); }
    }}>{t(($) => $.delivery.fromMemory.confirm)}</Button><Button type="button" variant="outline" disabled={disabled} onClick={() => {
      if (!isCollaborationScopeCurrent(scope)) return;
      try { removePersonalWorkTransfer(proposal); done(); } catch { setFailed(true); }
    }}>{t(($) => $.personalWork.cancel)}</Button></div>
  </section>;
}

function HandoffSelection({ scope, issue, form, disabled, onCancel, onPending, onApplied }: {
  scope: CollaborationScope; issue: CollaborationIssue; form: CollaborationDeliveryForm; disabled: boolean; onCancel: () => void; onPending: (id: string) => void; onApplied: () => void;
}) {
  const { t } = useT("collaboration"), id = useId(), client = useQueryClient();
  const memory = useQuery({ ...collaborationMemoryOptions(client, scope, issue.id), enabled: !disabled });
  const [selection, setSelection] = useState<{ version: string; start: number; end: number } | null>(null);
  const [destination, setDestination] = useState<"result" | "basis">("result");
  const [preview, setPreview] = useState<{ form: CollaborationDeliveryForm; identity: string } | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const alive = useRef(true);
  const currentForm = useRef(form); currentForm.current = form;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const materials = useQuery({ ...personalWorkMaterialsOptions(client, scope, issue.id, selection ? [{ kind: "memory", issue_id: issue.id, version: selection.version }] : []), enabled: !!selection && !disabled });
  const material = !materials.isError ? materials.data?.[0] : undefined;
  const excerpt = material && selection ? personalWorkPlainText(material.content.slice(selection.start, selection.end)) : "";
  const incoming = { result: destination === "result" ? excerpt : "", basis: destination === "basis" ? excerpt : "" };
  const identity = JSON.stringify([selection, destination, material?.reference, material?.latestVersion]);
  const valid = !!excerpt && !!material && !materials.isFetching && !disabled && !busy;
  return <section className="min-w-0 space-y-3 rounded-md border border-border p-4" aria-label={t(($) => $.delivery.fromMemory.open)}>
    <p className="text-caption text-muted-foreground">{t(($) => $.delivery.fromMemory.hint)}</p>
    {memory.isFetching && <p role="status">{t(($) => $.delivery.fromMemory.load)}</p>}
    {memory.data && !memory.isError && <><label htmlFor={id} className="block text-body">{t(($) => $.delivery.fromMemory.selectText)} · {t(($) => $.knowledge.version, { version: memory.data.version })}</label>
      <Textarea id={id} readOnly value={memory.data.content} className="max-h-80 min-h-40" onSelect={(event) => {
        const { selectionStart: start, selectionEnd: end } = event.currentTarget;
        if (start !== end && memory.data && memory.data.version !== "0") { setSelection({ version: memory.data.version, start, end }); setPreview(null); }
      }} /></>}
    {(memory.isError || materials.isError || failed) && <div role="alert"><p>{t(($) => $.delivery.fromMemory.unavailable)}</p>
      <Button type="button" variant="outline" onClick={() => { setFailed(false); void memory.refetch(); if (selection) void materials.refetch(); }}>{t(($) => $.knowledge.refresh)}</Button></div>}
    {material && <><p className="text-caption">{t(($) => $.delivery.fromMemory.excerpt)} · {t(($) => $.knowledge.version, { version: material.reference.version })}</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-sans text-body [overflow-wrap:anywhere]">{excerpt}</pre></>}
    <KnowledgeSelect label={t(($) => $.delivery.fromMemory.destination)} value={destination} disabled={disabled || busy} items={[{ value: "result", label: t(($) => $.delivery.result) }, { value: "basis", label: t(($) => $.delivery.basis) }]}
      onChange={(value) => { if (value === "result" || value === "basis") { setDestination(value); setPreview(null); } }} />
    {preview && preview.identity === identity && material && <MergePreview form={preview.form} incoming={incoming} />}
    <div className="flex flex-wrap gap-2">{!preview || preview.identity !== identity ? <Button type="button" disabled={!valid} onClick={() => setPreview({ form, identity })}>{t(($) => $.delivery.fromMemory.preview)}</Button>
      : <Button type="button" disabled={!valid} onClick={() => {
        if (!valid || !selection || !isCollaborationScopeCurrent(scope)) return;
        setBusy(true); setFailed(false);
        void (async () => {
          const refreshed = await materials.refetch();
          const current = refreshed.isError ? undefined : refreshed.data?.[0];
          if (!alive.current || !isCollaborationScopeCurrent(scope)) return;
          if (!current || JSON.stringify(current.reference) !== JSON.stringify(material.reference) || current.latestVersion !== material.latestVersion) { setPreview(null); setFailed(true); return; }
          if (JSON.stringify(currentForm.current) !== JSON.stringify(preview.form)) { setPreview({ form: currentForm.current, identity }); return; }
          const proposal = prepareMemoryWorkTransfer({ ...scope, issueId: issue.id }, selection.version, incoming);
          const result = appendMemoryWorkTransfer(proposal, preview.form);
          if (result.state === "changed") onPending(proposal.transferId); else onApplied();
        })().catch(() => setFailed(true)).finally(() => setBusy(false));
      }}>{t(($) => $.delivery.fromMemory.confirm)}</Button>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => { alive.current = false; onCancel(); }}>{t(($) => $.personalWork.cancel)}</Button></div>
  </section>;
}
