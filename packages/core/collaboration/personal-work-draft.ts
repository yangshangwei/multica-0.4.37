import { z } from "zod";
import { defaultStorage } from "../platform/storage";
import type { StorageAdapter } from "../types/storage";
import { PersonalWorkCreationInputSchema, PersonalWorkInputsCreationInputSchema, PersonalWorkSourceRefsSchema } from "./personal-work-schema";
import { positiveVersion } from "./version";

const uuid = z.uuid().transform((value) => value.toLowerCase());
// Callers may pass the live CollaborationScope; persist only durable identity.
const scopeSchema = z.object({ server: z.string(), userId: uuid, issueId: uuid });
const targetSchema = z.strictObject({ workspaceId: uuid, issueId: uuid });
const text = z.string().max(1_000_000);
const base = { scope: scopeSchema, transferId: uuid, createdAt: z.number(), applied: z.boolean() };
const transferSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...base, kind: z.literal("delivery"), target: targetSchema, result: text, basis: text }),
  z.strictObject({ ...base, kind: z.literal("memory"), version: positiveVersion, result: text, basis: text }),
  z.strictObject({ ...base, kind: z.literal("revision"), target: targetSchema, decisionId: z.string().min(1).max(200), content: text }),
]);
const requestFields = { kind: z.literal("request"), scope: scopeSchema, createdAt: z.number() };
export const PersonalWorkCreationDraftSchema = z.union([
  z.strictObject({ ...requestFields, inputsVersion: z.never().optional(), input: PersonalWorkCreationInputSchema }),
  z.strictObject({ ...requestFields, inputsVersion: z.literal(1), input: PersonalWorkInputsCreationInputSchema }),
]);
export const PersonalWorkFormSchema = z.strictObject({
  kind: z.literal("form"), scope: scopeSchema, targetWorkspaceId: uuid,
  agentId: z.string(), title: z.string(), description: text, status: z.string(), priority: z.string(),
  projectId: uuid.nullable().optional(), sourceRefs: PersonalWorkSourceRefsSchema.optional(),
  sourceObservedVersions: z.array(z.string()).max(32).optional(),
});
const recordSchema = z.union([transferSchema, PersonalWorkCreationDraftSchema, PersonalWorkFormSchema]);
export type PersonalWorkScope = z.infer<typeof scopeSchema>;
export type PersonalWorkTransfer = z.infer<typeof transferSchema>;
export type PersonalWorkCreationDraft = z.infer<typeof PersonalWorkCreationDraftSchema>;
export type PersonalWorkForm = z.infer<typeof PersonalWorkFormSchema>;
type Record = z.infer<typeof recordSchema>;
type TransferInput = Omit<Extract<PersonalWorkTransfer, { kind: "delivery" }>, keyof typeof base> | Omit<Extract<PersonalWorkTransfer, { kind: "revision" }>, keyof typeof base>;
const prefix = "multica_personal_work:";
const listeners = new Set<() => void>();
let revision = 0;
export const personalWorkDraftRevision = () => revision;
export function subscribePersonalWorkDrafts(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function notify() { revision++; for (const listener of listeners) listener(); }
export class PersonalWorkDraftError extends Error {
  constructor() { super("Personal work draft could not be preserved"); this.name = "PersonalWorkDraftError"; }
}
function scopeKey(scope: PersonalWorkScope) { return encodeURIComponent(JSON.stringify([scope.server, scope.userId.toLowerCase(), scope.issueId.toLowerCase()])); }
function recordKey(record: Record) {
  const suffix = record.kind === "request" ? record.input.request_id : record.kind === "form" ? record.targetWorkspaceId : record.transferId;
  return `${prefix}${scopeKey(record.scope)}:${record.kind}:${suffix}`;
}
function read(identity: Pick<PersonalWorkScope, "server" | "userId">, storage: StorageAdapter): Record[] {
  try {
    if (!storage.keys) throw new PersonalWorkDraftError();
    const result: Record[] = [];
    for (const key of storage.keys()) {
      if (!key.startsWith(prefix)) continue;
      const tuple: unknown = JSON.parse(decodeURIComponent(key.slice(prefix.length).split(":")[0]!));
      if (!Array.isArray(tuple) || tuple[0] !== identity.server || tuple[1] !== identity.userId.toLowerCase()) continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const record = recordSchema.parse(JSON.parse(raw));
      if (recordKey(record) !== key) throw new PersonalWorkDraftError();
      result.push(record);
    }
    return result;
  } catch { throw new PersonalWorkDraftError(); }
}
function save(value: Record, storage: StorageAdapter) {
  try {
    if (!storage.keys) throw new PersonalWorkDraftError();
    const record = recordSchema.parse(value), key = recordKey(record), encoded = JSON.stringify(record);
    const old = storage.getItem(key);
    if (record.kind === "request" && old !== null && old !== encoded) throw new PersonalWorkDraftError();
    storage.setItem(key, encoded);
    if (storage.getItem(key) !== encoded) throw new PersonalWorkDraftError();
    notify();
  } catch { throw new PersonalWorkDraftError(); }
}
function remove(record: Record, storage: StorageAdapter) {
  storage.removeItem(recordKey(record));
  if (storage.getItem(recordKey(record)) !== null) throw new PersonalWorkDraftError();
  notify();
}

/** Copy text without executable mentions, embedded media or private resource URLs.
 * Ordinary links survive only when the user selected the text containing them.
 */
export function personalWorkPlainText(value: string): string {
  return value
    .replace(/\[([^\]]*)\]\((?:https?:\/\/[^/\s)]+)?\/account(?:[?#][^)]*)?\)/gi, "$1")
    .replace(/(?:https?:\/\/[^/\s<>)]*)?\/account[?#][^\s<>)]*/gi, "")
    .replace(/!\s*(?:file|video|audio)?\[[^\]]*\]\([^)]*\)/gi, "")
    .replace(/\[@\s+id="[^"]*"\s+label="([^"]*)"\]/g, "$1")
    .replace(/\[(@?[^\]]*)\]\(mention:[^)]*\)/gi, (_match, label: string) => label.replace(/^@/, ""))
    .replace(/\[([^\]]*)\]\((?:[^)]*\/(?:api\/(?:attachments|collaboration)|uploads\/)[^)]*|(?:attachment|file|data|blob):[^)]*)\)/gi, "$1")
    .replace(/(?:(?:https?:)?\/\/[^\s<>)]*)?\/(?:api\/(?:attachments|collaboration)|uploads)\/[^\s<>)]*/gi, "")
    .replace(/(?:mention|attachment|file|data|blob):[^\s<>)]*/gi, "")
    .replace(/<[^>]*>/g, "")
    .trim();
}
export function preparePersonalWorkTransfer(scope: PersonalWorkScope, input: Extract<TransferInput, { kind: "delivery" }>, storage?: StorageAdapter): Extract<PersonalWorkTransfer, { kind: "delivery" }>;
export function preparePersonalWorkTransfer(scope: PersonalWorkScope, input: Extract<TransferInput, { kind: "revision" }>, storage?: StorageAdapter): Extract<PersonalWorkTransfer, { kind: "revision" }>;
export function preparePersonalWorkTransfer(scope: PersonalWorkScope, input: TransferInput, storage: StorageAdapter = defaultStorage): PersonalWorkTransfer {
  if (input.kind === "revision") {
    const previous = read(scope, storage).find((entry): entry is Extract<PersonalWorkTransfer, { kind: "revision" }> =>
      entry.kind === "revision" && entry.scope.issueId === scope.issueId && entry.decisionId === input.decisionId && entry.target.workspaceId === input.target.workspaceId && entry.target.issueId === input.target.issueId);
    if (previous) return previous;
  }
  const record = transferSchema.parse({ ...input, scope, transferId: crypto.randomUUID(), createdAt: Date.now(), applied: false,
    ...(input.kind === "delivery" ? { result: personalWorkPlainText(input.result), basis: personalWorkPlainText(input.basis) } : { content: personalWorkPlainText(input.content) }),
  });
  save(record, storage);
  return record;
}
export function readPersonalWorkTransfers(scope: PersonalWorkScope, storage: StorageAdapter = defaultStorage) {
  return read(scope, storage).filter((entry): entry is Extract<PersonalWorkTransfer, { kind: "delivery" }> => entry.kind === "delivery" && entry.scope.issueId === scope.issueId && !entry.applied);
}
export type MemoryWorkTransfer = Extract<PersonalWorkTransfer, { kind: "memory" }>;
/** Called only after the human confirms the complete destination preview. */
export function prepareMemoryWorkTransfer(scope: PersonalWorkScope, version: string, selected: { result: string; basis: string }, storage: StorageAdapter = defaultStorage): MemoryWorkTransfer {
  const record = transferSchema.parse({ kind: "memory", scope, version, transferId: crypto.randomUUID(), createdAt: Date.now(), applied: false,
    result: personalWorkPlainText(selected.result), basis: personalWorkPlainText(selected.basis) });
  if (record.kind !== "memory") throw new PersonalWorkDraftError();
  save(record, storage); return record;
}
export function readMemoryWorkTransfers(scope: PersonalWorkScope, storage: StorageAdapter = defaultStorage): MemoryWorkTransfer[] {
  return read(scope, storage).filter((entry): entry is MemoryWorkTransfer => entry.kind === "memory" && entry.scope.issueId === scope.issueId && !entry.applied);
}
export function readPersonalWorkRevisions(identity: Pick<PersonalWorkScope, "server" | "userId">, target: z.infer<typeof targetSchema>, storage: StorageAdapter = defaultStorage) {
  return read(identity, storage).filter((entry): entry is Extract<PersonalWorkTransfer, { kind: "revision" }> => entry.kind === "revision" && entry.target.workspaceId === target.workspaceId && entry.target.issueId === target.issueId && !entry.applied);
}
export function consumePersonalWorkTransfer(record: PersonalWorkTransfer, storage: StorageAdapter = defaultStorage) {
  // Keep the decision identity after append; refresh must never append it again.
  if (record.kind === "revision") save({ ...record, content: "", applied: true }, storage);
  else remove(record, storage);
}

/** Retire applied sources before sending clears their destination draft marker. */
export function retireAppliedPersonalWorkTransfers(identity: Pick<PersonalWorkScope, "server" | "userId">, transferIds: readonly string[], storage: StorageAdapter = defaultStorage) {
  if (transferIds.length === 0) return;
  const applied = new Set(transferIds);
  for (const record of read(identity, storage)) {
    if ((record.kind === "delivery" || record.kind === "revision" || record.kind === "memory") && !record.applied && applied.has(record.transferId)) {
      consumePersonalWorkTransfer(record, storage);
    }
  }
}
export function removePersonalWorkTransfer(record: PersonalWorkTransfer, storage: StorageAdapter = defaultStorage) { remove(record, storage); }
export function previewPersonalWorkAppend(existing: { result: string; basis: string }, incoming: { result: string; basis: string }) {
  const append = (old: string, next: string) => !next.trim() ? old : old.trim() ? `${old}\n\n${next}` : next;
  return { result: append(existing.result, incoming.result), basis: append(existing.basis, incoming.basis), requiresConfirmation: Boolean(existing.result.trim() || existing.basis.trim()) };
}
export function savePersonalWorkForm(form: PersonalWorkForm, storage: StorageAdapter = defaultStorage) { save(form, storage); }
export function readPersonalWorkForm(scope: PersonalWorkScope, targetWorkspaceId: string, storage: StorageAdapter = defaultStorage) {
  return read(scope, storage).find((entry): entry is PersonalWorkForm => entry.kind === "form" && entry.scope.issueId === scope.issueId && entry.targetWorkspaceId === targetWorkspaceId);
}
export function savePersonalWorkCreation(draft: PersonalWorkCreationDraft, storage: StorageAdapter = defaultStorage) { save(draft, storage); }
export function readPersonalWorkCreations(scope: PersonalWorkScope, storage: StorageAdapter = defaultStorage) {
  return read(scope, storage).filter((entry): entry is PersonalWorkCreationDraft => entry.kind === "request" && entry.scope.issueId === scope.issueId);
}
export function removePersonalWorkCreation(draft: PersonalWorkCreationDraft, storage: StorageAdapter = defaultStorage) { remove(draft, storage); }
export function clearPersonalWorkDrafts(storage: StorageAdapter = defaultStorage, scope?: PersonalWorkScope) {
  try { for (const key of storage.keys?.() ?? []) if (key.startsWith(scope ? `${prefix}${scopeKey(scope)}:` : prefix)) storage.removeItem(key); }
  catch { /* Scope fences still prevent private drafts from being shown. */ }
  finally { notify(); }
}
export function retainPersonalWorkDraftScope(identity: Pick<PersonalWorkScope, "server" | "userId">, storage: StorageAdapter = defaultStorage) {
  try {
    for (const key of storage.keys?.() ?? []) {
      if (!key.startsWith(prefix)) continue;
      let owned = false;
      try {
        const tuple: unknown = JSON.parse(decodeURIComponent(key.slice(prefix.length).split(":")[0]!));
        owned = Array.isArray(tuple) && tuple[0] === identity.server && tuple[1] === identity.userId.toLowerCase();
      } catch { /* Invalid ownership never reveals another identity's draft. */ }
      if (!owned) storage.removeItem(key);
    }
  } catch { /* Scope fences still prevent private drafts from being shown. */ }
  finally { notify(); }
}
