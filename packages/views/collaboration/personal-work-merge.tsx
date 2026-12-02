import { consumePersonalWorkTransfer, readCollaborationDeliveryRecords, readPersonalWorkTransfers, previewPersonalWorkAppend, saveCollaborationDeliveryRecord, type CollaborationDeliveryForm, type PersonalWorkTransfer } from "@multica/core/collaboration";
import { useState } from "react";
import { Button } from "@multica/ui/components/ui/button";
import { useT } from "../i18n";

export type PersonalWorkResult = Extract<PersonalWorkTransfer, { kind: "delivery" }>;

/** A proposal cannot overwrite a form or become a formal submission. */
export function PersonalWorkResultMerge({ proposal, form, locked, done }: { proposal: PersonalWorkResult; form: CollaborationDeliveryForm; locked: boolean; done: () => void }) {
  const { t } = useT("collaboration");
  const [failed, setFailed] = useState(false);
  const [updatedPreview, setUpdatedPreview] = useState<CollaborationDeliveryForm | null>(null);
  const displayed = updatedPreview ?? form;
  return <section className="space-y-3 rounded-lg border p-4" aria-label={t(($) => $.personalWork.appendTitle)}>
    <p className="font-medium">{t(($) => $.personalWork.appendTitle)}</p>
    {(displayed.content || displayed.basis) && <div><p className="text-caption text-muted-foreground">{t(($) => $.personalWork.existingDraft)}</p><p className="whitespace-pre-wrap break-words">{displayed.content}</p><p className="whitespace-pre-wrap break-words">{displayed.basis}</p></div>}
    <div><p className="text-caption text-muted-foreground">{t(($) => $.personalWork.incoming)}</p><p className="whitespace-pre-wrap break-words">{proposal.result}</p><p className="whitespace-pre-wrap break-words">{proposal.basis}</p></div>
    <p className="text-caption text-muted-foreground">{t(($) => $.personalWork.deliveryAudience)}</p>
    {failed && <p role="alert">{t(($) => $.personalWork.storageError)}</p>}
    <div className="flex flex-wrap gap-2"><Button type="button" disabled={locked} onClick={() => {
      try {
        if (!readPersonalWorkTransfers(proposal.scope).some((entry) => entry.transferId === proposal.transferId)) { done(); return; }
        const latest = readCollaborationDeliveryRecords(form.scope).find((entry): entry is CollaborationDeliveryForm => entry.kind === "form" && entry.draftId === form.draftId && entry.purpose === "result") ?? form;
        if (!latest.personalWorkTransferIds?.includes(proposal.transferId)) {
          if (JSON.stringify(latest) !== JSON.stringify(displayed)) { setUpdatedPreview(latest); return; }
          const merged = previewPersonalWorkAppend({ result: latest.content, basis: latest.basis ?? "" }, proposal);
          saveCollaborationDeliveryRecord({ ...latest, content: merged.result, basis: merged.basis, sourceCommentId: null, personalWorkTransferIds: [...(latest.personalWorkTransferIds ?? []), proposal.transferId] });
        }
        consumePersonalWorkTransfer(proposal); done();
      } catch { setFailed(true); }
    }}>{t(($) => $.personalWork.append)}</Button><Button type="button" variant="outline" onClick={done}>{t(($) => $.personalWork.cancel)}</Button></div>
  </section>;
}
