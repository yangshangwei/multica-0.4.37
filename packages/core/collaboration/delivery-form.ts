import { useState, useSyncExternalStore } from "react";
import { collaborationDeliveryRevision, finishCollaborationDeliveryDraft, newCollaborationDeliveryForm, readCollaborationDeliveryRecords,
  saveCollaborationDeliveryRecord, subscribeCollaborationDelivery, type CollaborationDeliveryForm, type CollaborationDeliveryScope,
  type CollaborationUploadDraft, type CollaborationCreationDraft, type CollaborationDeliveryRequest } from "./delivery-draft";

/** Mount under an authorized context key; drafts are shared by both clients. */
export function useCollaborationDeliveryForm(scope: CollaborationDeliveryScope, purpose: CollaborationDeliveryForm["purpose"], selection?: { informationRequestId: string | null }) {
  useSyncExternalStore(subscribeCollaborationDelivery, collaborationDeliveryRevision, () => 0);
  const [error, setError] = useState<unknown>(null);
  let storedError: unknown = null;
  let records: ReturnType<typeof readCollaborationDeliveryRecords> = [];
  try { records = readCollaborationDeliveryRecords(scope); } catch (caught) { storedError = caught; }
  const informationRequestId = selection?.informationRequestId?.toLowerCase() ?? null;
  const selectedForm = (record: (typeof records)[number]): record is CollaborationDeliveryForm => record.kind === "form" && record.purpose === purpose &&
    (record.informationRequestId ?? null) === informationRequestId;
  const freshForm = () => newCollaborationDeliveryForm(scope, purpose, { informationRequestId });
  const saved = records.find(selectedForm);
  const [current, setCurrent] = useState(() => ({ form: saved ?? freshForm(), persisted: saved !== undefined }));
  const changedTarget = (current.form.informationRequestId ?? null) !== informationRequestId;
  const stored = records.find((record): record is CollaborationDeliveryForm => selectedForm(record) && record.draftId === current.form.draftId);
  // A request may finish after its original component unmounts. A remounted
  // form must observe retirement rather than resurrect the consumed draft.
  if (changedTarget) setCurrent({ form: saved ?? freshForm(), persisted: saved !== undefined });
  else if (!storedError && saved && !stored && !current.persisted) setCurrent({ form: saved, persisted: true });
  else if (!storedError && stored && !current.persisted) setCurrent({ ...current, persisted: true });
  else if (!storedError && !stored && current.persisted) setCurrent({ form: saved ?? freshForm(), persisted: saved !== undefined });
  const form = stored ?? (!current.persisted && saved ? saved : current.form);
  const update = (fields: Partial<Pick<CollaborationDeliveryForm, "title" | "content" | "recipientQuery" | "recipient" | "selectedAttachmentIds" | "initialFields" | "parentCommentId" | "basis" | "sourceCommentId">>) => {
    try {
      const latest = readCollaborationDeliveryRecords(scope).find((record): record is CollaborationDeliveryForm => record.kind === "form" && record.purpose === purpose && record.draftId === form.draftId) ?? form;
      saveCollaborationDeliveryRecord({ ...latest, ...fields });
      setError(null);
    } catch (caught) { setError(caught); }
  };
  const reset = () => {
    try {
      finishCollaborationDeliveryDraft(scope, form.draftId);
      setCurrent({ form: freshForm(), persisted: false });
      setError(null);
    } catch (caught) { setError(caught); }
  };
  return { form, update, reset, error: error ?? storedError,
    uploads: records.filter((record): record is CollaborationUploadDraft => record.kind === "upload" && record.draftId === form.draftId),
    creations: records.filter((record): record is CollaborationCreationDraft => record.kind === "creation" && record.draftId === form.draftId),
    deliveries: records.filter((record): record is CollaborationDeliveryRequest => record.kind === "delivery" && record.draftId === form.draftId) };
}
