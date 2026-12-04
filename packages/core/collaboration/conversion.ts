import { z } from "zod";
import { infiniteQueryOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import { ApiError, getApi } from "../api";
import { defaultStorage } from "../platform/storage";
import type { StorageAdapter } from "../types/storage";
import { collaborationKeys, CollaborationUnavailableError, isCollaborationScopeCurrent, type CollaborationScope } from "./access";
import { invalidateCollaborationSourceViews } from "./invalidation";
import { ConversionRequestSchema, ConversionResultSchema, ConversionAcceptanceValuesSchema, type ConversionRequest, type ConversionResult, type ConversionSection, type ConversionMaterialsPage, type ConversionPreparationFiles } from "./conversion-schema";

const uuid = z.uuid().transform(value => value.toLowerCase());
const recordSchema = z.strictObject({ server: z.string(), actorId: uuid, sourceId: uuid, issueId: uuid, requestId: uuid,
  request: ConversionRequestSchema, createdAt: z.number().int().nonnegative() });
export type ConversionOperationRecord = z.infer<typeof recordSchema>;
const prefix = "multica_collaboration_conversion:";
const listeners = new Set<() => void>();
let revision = 0;
export const conversionOperationRevision = () => revision;
export function subscribeConversionOperations(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function notify() { revision++; for (const listener of listeners) listener(); }
function recordKey(scope: Pick<CollaborationScope, "server" | "userId">, sourceId: string, issueId: string) {
  return prefix + encodeURIComponent(JSON.stringify([scope.server, uuid.parse(scope.userId), uuid.parse(sourceId), uuid.parse(issueId)]));
}
export class ConversionRecoveryStorageError extends Error {
  constructor() { super("Conversion recovery could not be preserved"); this.name = "ConversionRecoveryStorageError"; }
}
export function readConversionScopeOperations(scope: Pick<CollaborationScope, "server" | "userId">, storage: StorageAdapter = defaultStorage): ConversionOperationRecord[] {
  try {
    if (!storage.keys) throw new ConversionRecoveryStorageError();
    const scopePrefix = prefix + encodeURIComponent(JSON.stringify([scope.server, uuid.parse(scope.userId)]).slice(0, -1) + ",");
    return storage.keys().filter(key => key.startsWith(scopePrefix) && key.includes(":request:")).map(key => {
      const record = recordSchema.parse(JSON.parse(storage.getItem(key) ?? "null"));
      if (record.server !== scope.server || record.actorId !== scope.userId.toLowerCase() || `${recordKey({ server: record.server, userId: record.actorId }, record.sourceId, record.issueId)}:request:${record.requestId}` !== key) throw new ConversionRecoveryStorageError();
      return record;
    }).sort((a, b) => a.createdAt - b.createdAt || a.requestId.localeCompare(b.requestId));
  } catch { throw new ConversionRecoveryStorageError(); }
}
export function readConversionOperations(scope: Pick<CollaborationScope, "server" | "userId">, sourceId: string, issueId: string, storage: StorageAdapter = defaultStorage): ConversionOperationRecord[] {
  try {
    if (!storage.keys) throw new ConversionRecoveryStorageError();
    const prefix = recordKey(scope, sourceId, issueId) + ":request:";
    return storage.keys().filter(key => key.startsWith(prefix)).map(key => {
      const record = recordSchema.parse(JSON.parse(storage.getItem(key) ?? "null"));
      if (`${recordKey({ server: record.server, userId: record.actorId }, record.sourceId, record.issueId)}:request:${record.requestId}` !== key) throw new ConversionRecoveryStorageError();
      return record;
    }).sort((a, b) => a.createdAt - b.createdAt || a.requestId.localeCompare(b.requestId));
  } catch { throw new ConversionRecoveryStorageError(); }
}
export function readConversionOperation(scope: Pick<CollaborationScope, "server" | "userId">, sourceId: string, issueId: string, storage: StorageAdapter = defaultStorage): ConversionOperationRecord | null {
  return readConversionOperations(scope, sourceId, issueId, storage)[0] ?? null;
}
const checkpointSchema = z.strictObject({ record: recordSchema, result: ConversionResultSchema.refine(value => "outcome" in value) });
export function readConversionCheckpoint(scope: Pick<CollaborationScope, "server" | "userId">, sourceId: string, issueId: string, storage: StorageAdapter = defaultStorage) {
  try {
    const raw = storage.getItem(recordKey(scope, sourceId, issueId) + ":settled");
    if (raw === null) return null;
    const checkpoint = checkpointSchema.parse(JSON.parse(raw));
    if (recordKey({ server: checkpoint.record.server, userId: checkpoint.record.actorId }, checkpoint.record.sourceId, checkpoint.record.issueId) !== recordKey(scope, sourceId, issueId) || !matchesConversionResult(checkpoint.record, checkpoint.result)) throw new ConversionRecoveryStorageError();
    return checkpoint;
  } catch { throw new ConversionRecoveryStorageError(); }
}
const formSchema = z.strictObject({ recipientId: uuid.nullable(), fields: ConversionAcceptanceValuesSchema.nullable() });
export type ConversionFormDraft = z.infer<typeof formSchema>;
export function readConversionForm(scope: CollaborationScope, sourceId: string, issueId: string, storage: StorageAdapter = defaultStorage): ConversionFormDraft | null {
  try { const raw = storage.getItem(recordKey(scope, sourceId, issueId) + ":form"); return raw === null ? null : formSchema.parse(JSON.parse(raw)); }
  catch { throw new ConversionRecoveryStorageError(); }
}
export function saveConversionForm(scope: CollaborationScope, sourceId: string, issueId: string, value: ConversionFormDraft, storage: StorageAdapter = defaultStorage) {
  try {
    const key = recordKey(scope, sourceId, issueId) + ":form"; const encoded = JSON.stringify(formSchema.parse(value));
    storage.setItem(key, encoded); if (storage.getItem(key) !== encoded) throw new ConversionRecoveryStorageError();
  } catch { throw new ConversionRecoveryStorageError(); }
}
export function prepareConversionOperation(scope: CollaborationScope, sourceId: string, issueId: string, requestId: string, request: ConversionRequest): ConversionOperationRecord {
  const record = recordSchema.parse({ server: scope.server, actorId: scope.userId, sourceId, issueId, requestId, request, createdAt: Date.now() });
  if (record.request.kind === "conversion_commit" && record.request.input.acceptance_fields?.label_ids) record.request.input.acceptance_fields.label_ids.sort();
  return record;
}
function saveRecord(record: ConversionOperationRecord, storage: StorageAdapter) {
  try {
    const key = recordKey({ server: record.server, userId: record.actorId }, record.sourceId, record.issueId) + ":request:" + record.requestId;
    const encoded = JSON.stringify(recordSchema.parse(record));
    const previous = storage.getItem(key);
    if (previous !== null && previous !== encoded) throw new ConversionRecoveryStorageError();
    storage.setItem(key, encoded);
    if (storage.getItem(key) !== encoded) throw new ConversionRecoveryStorageError();
    notify();
  } catch { throw new ConversionRecoveryStorageError(); }
}
function retireRecord(record: ConversionOperationRecord, result: ConversionResult, storage: StorageAdapter) {
  const base = recordKey({ server: record.server, userId: record.actorId }, record.sourceId, record.issueId);
  const key = base + ":request:" + record.requestId;
  const current = readConversionOperations({ server: record.server, userId: record.actorId }, record.sourceId, record.issueId, storage).find(r => r.requestId === record.requestId);
  if (!current || JSON.stringify(current) !== JSON.stringify(record)) throw new ConversionRecoveryStorageError();
  // Persist a content-free completion checkpoint before retiring the request.
  // A storage failure leaves the immutable key available for GET recovery.
  const encoded = JSON.stringify(checkpointSchema.parse({ record, result }));
  storage.setItem(base + ":settled", encoded);
  if (storage.getItem(base + ":settled") !== encoded) throw new ConversionRecoveryStorageError();
  storage.removeItem(key);
  if (storage.getItem(key) !== null) throw new ConversionRecoveryStorageError();
  notify();
}
export function matchesConversionResult(record: ConversionOperationRecord, result: ConversionResult): boolean {
  return result.actor_user_id === record.actorId && result.source_workspace_id === record.sourceId && result.issue_id === record.issueId && result.request_id === record.requestId &&
    (!("operation_kind" in result) || result.operation_kind === record.request.kind) &&
    (record.request.kind === "preparation_create" || "preparation_id" in result && result.preparation_id === record.request.preparationId || result.code === "operation_not_found") &&
    (record.request.kind !== "conversion_commit" || !("mode" in result) || result.mode === record.request.input.mode);
}
const queryKey = (scope: CollaborationScope, sourceId: string, issueId: string) => [...collaborationKeys.issue(scope, issueId), "conversion", sourceId.toLowerCase()] as const;
export const collaborationConversionKey = queryKey;
const access = new WeakMap<QueryClient, Map<string, { epoch: number; denied: boolean }>>();
function accessState(client: QueryClient, key: readonly unknown[]) {
  let map = access.get(client); if (!map) { map = new Map(); access.set(client, map); }
  const id = JSON.stringify(key);
  let state = map.get(id); if (!state) { state = { epoch: 0, denied: false }; map.set(id, state); }
  return state;
}
export function conversionContentAccessDenied(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string) {
  return accessState(client, queryKey(scope, sourceId, issueId)).denied;
}
export function clearConversionContent(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string) {
  const key = queryKey(scope, sourceId, issueId);
  try { defaultStorage.removeItem(recordKey(scope, sourceId, issueId) + ":form"); } catch { /* In-memory content fencing must still run on storage failure. */ }
  const state = accessState(client, key); state.epoch++; state.denied = true;
  void client.cancelQueries({ queryKey: key }, { revert: false });
  for (const query of client.getQueryCache().findAll({ queryKey: key })) query.setState({ data: undefined, dataUpdatedAt: 0, error: null, status: "pending" });
}
function assertCurrent(scope: CollaborationScope) { if (!isCollaborationScopeCurrent(scope)) throw new DOMException("Conversion account changed", "AbortError"); }
function currentDenial(error: unknown) { return error instanceof ApiError && !error.isStaleAuthResponse && [401, 403].includes(error.status); }
async function protectedRead<T extends { actor_user_id: string }>(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string, read: () => Promise<T | null>, authority = false): Promise<T> {
  assertCurrent(scope);
  const key = queryKey(scope, sourceId, issueId); const state = accessState(client, key); const before = state.epoch;
  if (state.denied && !authority) throw new CollaborationUnavailableError();
  try {
    const value = await read(); assertCurrent(scope);
    if (before !== state.epoch) throw new DOMException("Conversion access changed", "AbortError");
    if (value === null || value.actor_user_id !== scope.userId.toLowerCase()) throw new CollaborationUnavailableError();
    if (authority) state.denied = false;
    return value;
  } catch (error) {
    assertCurrent(scope);
    if (before !== state.epoch) throw new DOMException("Conversion access changed", "AbortError");
    if (currentDenial(error)) clearConversionContent(client, scope, sourceId, issueId);
    else if (error instanceof ApiError && error.status === 404 && !error.isStaleAuthResponse) {
      // Optional conversion routes can be missing on an older server. Only an
      // authoritative source read can establish content loss in that case.
      try { await getApi().getIssue(issueId, { workspaceId: sourceId }); }
      catch (authorityError) {
        assertCurrent(scope);
        if (currentDenial(authorityError) || authorityError instanceof ApiError && authorityError.status === 404 && !authorityError.isStaleAuthResponse) clearConversionContent(client, scope, sourceId, issueId);
      }
      assertCurrent(scope);
    }
    throw error;
  }
}
export function collaborationConversionOptions(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string) {
  return queryOptions({ queryKey: [...queryKey(scope, sourceId, issueId), "options"], retry: false, staleTime: 0,
    queryFn: ({ signal }) => protectedRead(client, scope, sourceId, issueId, () => getApi().getCollaborationConversionOptions(sourceId, issueId, { signal }), true) });
}
export function collaborationConversionPreparationOptions(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string, preparationId: string) {
  return queryOptions({ queryKey: [...queryKey(scope, sourceId, issueId), "preparation", preparationId], retry: false, staleTime: 0,
    queryFn: ({ signal }) => protectedRead(client, scope, sourceId, issueId, () => getApi().getCollaborationConversionPreparation(sourceId, issueId, preparationId, { signal })) });
}
export function validateConversionMaterialPages(pages: ConversionMaterialsPage[]): boolean {
  if (!pages.length) return false;
  const first = pages[0]!; const seen = new Set<string>(); const cursors = new Set<string>();
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]!;
    if (page.snapshot_token !== first.snapshot_token || page.section !== first.section || page.issue_id !== first.issue_id || page.source_workspace_id !== first.source_workspace_id || page.actor_user_id !== first.actor_user_id || page.total !== first.total || i < pages.length - 1 && page.complete) return false;
    if (page.next_cursor !== null) { if (cursors.has(page.next_cursor)) return false; cursors.add(page.next_cursor); }
    for (const item of page.items) {
      const id = "source_attachment_id" in item ? item.source_attachment_id : "id" in item ? item.id : item.issue_id;
      if (seen.has(id)) return false; seen.add(id);
    }
  }
  return seen.size <= first.total && (!pages.at(-1)!.complete || seen.size === first.total);
}
export function collaborationConversionMaterialsOptions(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string, snapshotToken: string, section: ConversionSection) {
  return infiniteQueryOptions({ queryKey: [...queryKey(scope, sourceId, issueId), "materials", snapshotToken, section], initialPageParam: undefined as string | undefined, retry: false, staleTime: 0,
    queryFn: ({ pageParam, signal }) => protectedRead(client, scope, sourceId, issueId, () => getApi().getCollaborationConversionMaterials(sourceId, issueId, snapshotToken, section, pageParam, { signal })),
    getNextPageParam: (last, pages) => { if (!validateConversionMaterialPages(pages)) throw new CollaborationUnavailableError(); return last.next_cursor ?? undefined; },
    select: data => { if (!validateConversionMaterialPages(data.pages)) throw new CollaborationUnavailableError(); return data; },
  });
}

export function validateConversionPreparationPages(pages: ConversionPreparationFiles[]): boolean {
  if (!pages.length) return false;
  const first = pages[0]!; const seen = new Set<string>(); const cursors = new Set<string>();
  for (let index = 0; index < pages.length; index++) {
    const page = pages[index]!;
    if (page.preparation_id !== first.preparation_id || page.preparation_revision !== first.preparation_revision || page.issue_id !== first.issue_id || page.source_workspace_id !== first.source_workspace_id || page.actor_user_id !== first.actor_user_id || page.total !== first.total || index < pages.length - 1 && page.complete) return false;
    if (page.next_cursor !== null) { if (cursors.has(page.next_cursor)) return false; cursors.add(page.next_cursor); }
    for (const file of page.items) { if (seen.has(file.source_attachment_id)) return false; seen.add(file.source_attachment_id); }
  }
  return seen.size <= first.total && (!pages.at(-1)!.complete || seen.size === first.total);
}
export function collaborationConversionPreparationFilesOptions(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string, preparationId: string) {
  return infiniteQueryOptions({ queryKey: [...queryKey(scope, sourceId, issueId), "preparation", preparationId, "files"], initialPageParam: undefined as string | undefined, retry: false, staleTime: 0,
    queryFn: ({ pageParam, signal }) => protectedRead(client, scope, sourceId, issueId, () => getApi().getCollaborationConversionPreparationFiles(sourceId, issueId, preparationId, pageParam, { signal })),
    getNextPageParam: (last, pages) => { if (!validateConversionPreparationPages(pages)) throw new CollaborationUnavailableError(); return last.next_cursor ?? undefined; },
    select: data => { if (!validateConversionPreparationPages(data.pages)) throw new CollaborationUnavailableError(); return data; },
  });
}
export async function readConversionFile(client: QueryClient, scope: CollaborationScope, sourceId: string, issueId: string, preparationId: string, attachmentId: string, signal?: AbortSignal) {
  const value = await protectedRead(client, scope, sourceId, issueId, async () => ({ actor_user_id: scope.userId.toLowerCase(),
    bytes: await getApi().getCollaborationConversionFile(sourceId, issueId, preparationId, attachmentId, { signal }) }));
  return value.bytes;
}

/** Closing a view never calls this with a cancellation signal or clears its key. */
export async function executeConversionOperation(client: QueryClient, scope: CollaborationScope, value: ConversionOperationRecord,
  action: "send" | "recover" | "continue" = "send", storage: StorageAdapter = defaultStorage): Promise<ConversionResult> {
  const record = recordSchema.parse(value);
  assertCurrent(scope);
  if (record.server !== scope.server || record.actorId !== scope.userId.toLowerCase()) throw new CollaborationUnavailableError();
  const pending = readConversionOperations(scope, record.sourceId, record.issueId, storage);
  const current = pending.find(r => r.requestId === record.requestId);
  if (action === "send" && pending.length > 0) throw new CollaborationUnavailableError();
  if (action !== "send" && (!current || JSON.stringify(current) !== JSON.stringify(record))) throw new CollaborationUnavailableError();
  saveRecord(record, storage);
  const readResult = async () => {
    const result = await getApi().getCollaborationConversionResult(record.sourceId, record.issueId, record.requestId);
    assertCurrent(scope);
    if (!result || !matchesConversionResult(record, result)) throw new CollaborationUnavailableError();
    return result;
  };
  // Explicit continuation must establish absence again. A late first POST may
  // have completed since the UI displayed its previous not-found response.
  let result: ConversionResult | null = null;
  if (action !== "send") result = await readResult();
  if (action === "send" || action === "continue" && result?.code === "operation_not_found") {
    const options = await protectedRead(client, scope, record.sourceId, record.issueId, () => getApi().getCollaborationConversionOptions(record.sourceId, record.issueId), true);
    if (!options.eligible && record.request.kind !== "preparation_cancel") throw new CollaborationUnavailableError();
    try { result = await getApi().postCollaborationConversion(record.sourceId, record.issueId, record.requestId, record.request); }
    catch (error) {
      assertCurrent(scope);
      if (currentDenial(error)) clearConversionContent(client, scope, record.sourceId, record.issueId);
      throw error;
    }
    assertCurrent(scope);
  }
  if (!result || !matchesConversionResult(record, result)) throw new CollaborationUnavailableError();
  if ("outcome" in result) {
    retireRecord(record, result, storage);
    if (result.outcome === "rejected" && result.code === "authorization_changed") clearConversionContent(client, scope, record.sourceId, record.issueId);
    if (result.outcome === "converted") {
      storage.removeItem(recordKey(scope, record.sourceId, record.issueId) + ":form");
      invalidateCollaborationSourceViews(client, scope, record.issueId, record.sourceId);
      void client.invalidateQueries({ queryKey: ["triage", record.sourceId] });
      void client.invalidateQueries({ queryKey: collaborationKeys.scope(scope) });
    } else void client.invalidateQueries({ queryKey: queryKey(scope, record.sourceId, record.issueId) });
  }
  return result;
}
