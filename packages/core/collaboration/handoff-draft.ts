import { defaultStorage } from "../platform/storage";
import type { StorageAdapter } from "../types/storage";
import { readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord, type CollaborationDeliveryForm } from "./delivery-draft";
import { consumePersonalWorkTransfer, PersonalWorkDraftError, previewPersonalWorkAppend, readMemoryWorkTransfers, type MemoryWorkTransfer } from "./personal-work-draft";

/** Destination text and the applied marker commit together before source retirement. */
export function appendMemoryWorkTransfer(proposal: MemoryWorkTransfer, previewed: CollaborationDeliveryForm, storage: StorageAdapter = defaultStorage): { state: "applied" | "changed"; form: CollaborationDeliveryForm } {
  const { scope } = previewed;
  if (scope.context.kind !== "issue" || scope.context.issueId !== proposal.scope.issueId || scope.server !== proposal.scope.server || scope.userId !== proposal.scope.userId || previewed.purpose !== "result") throw new PersonalWorkDraftError();
  const forms = readCollaborationDeliveryRecords(scope, storage).filter((entry): entry is CollaborationDeliveryForm => entry.kind === "form" && entry.purpose === "result");
  const latest = forms.find((entry) => entry.draftId === previewed.draftId) ?? forms[0] ?? previewed;
  if (!readMemoryWorkTransfers(proposal.scope, storage).some((entry) => entry.transferId === proposal.transferId)) return { state: "applied", form: latest };
  if (!latest.personalWorkTransferIds?.includes(proposal.transferId)) {
    if (JSON.stringify(latest) !== JSON.stringify(previewed)) return { state: "changed", form: latest };
    const merged = previewPersonalWorkAppend({ result: latest.content, basis: latest.basis ?? "" }, proposal);
    const form = { ...latest, content: merged.result, basis: merged.basis, sourceCommentId: null, personalWorkTransferIds: [...(latest.personalWorkTransferIds ?? []), proposal.transferId] };
    saveCollaborationDeliveryRecord(form, storage);
    consumePersonalWorkTransfer(proposal, storage);
    return { state: "applied", form };
  }
  consumePersonalWorkTransfer(proposal, storage);
  return { state: "applied", form: latest };
}
