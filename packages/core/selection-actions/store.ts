import { create } from "zustand";
import { z } from "zod";
import type { StorageAdapter } from "../types/storage";
import {
  sameSelectionScope, selectionScopeKey,
  type SelectionAction, type SelectionCreateIntent, type SelectionExcerpt,
  type SelectionOperation, type SelectionOperationPatch, type SelectionScope,
} from "./types";

export const SELECTION_STORAGE_KEY = "multica_selection_actions";
type Identity = Omit<SelectionScope, "generation">;
const text = z.string();
const excerptSchema = z.object({
  version: z.literal(1), text, label: text, capturedAt: text, locatorPath: text.optional(),
  visibility: z.enum(["workspace", "private_chat"]),
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("issue_description"), issueId: text }),
    z.object({ kind: z.literal("issue_comment"), issueId: text, commentId: text }),
    z.object({ kind: z.literal("chat_reply"), sessionId: text, messageId: text }),
  ]),
});
const intentSchema = z.enum(["create_only", "create_and_start"]);
const operationSchema = z.object({
  id: text, action: z.enum(["quote", "ask", "create_issue", "append_issue"]),
  scope: z.object({ server: text, viewerId: text, workspaceId: text, generation: z.number().int() }),
  excerpt: excerptSchema, draftKey: text, revision: z.number().int().nonnegative(),
  status: z.enum(["draft", "submitting", "saved", "unknown"]),
  execution: z.enum(["none", "unconfirmed", "accepted", "queued", "running", "blocked"]),
  handoff: z.enum(["pending", "consumed"]),
  targetId: text.optional(), sessionId: text.optional(), issueId: text.optional(), commentId: text.optional(), requestKey: text.optional(), messageId: text.optional(), taskId: text.optional(),
});
const storedSchema = z.object({ version: z.literal(1), scopes: z.record(text, z.object({ defaultCreateIntent: intentSchema, operation: operationSchema.nullable(), unresolvedOperations: z.array(operationSchema).optional() })) });
type Stored = z.infer<typeof storedSchema>;
type Result = SelectionOperationPatch & { status: "draft" | "saved" | "unknown" };

export interface SelectionActionState {
  scope: SelectionScope | null;
  ready: boolean;
  generation: number;
  presentationRevision: number;
  operation: SelectionOperation | null;
  unresolvedOperations: SelectionOperation[];
  defaultCreateIntent: SelectionCreateIntent;
  preferenceStatus: "idle" | "loading" | "saving" | "error";
  persistenceError: boolean;
  captureScope: (expectedWorkspaceId?: string, expectedViewerId?: string) => SelectionScope | null;
  isCurrent: (scope: SelectionScope) => boolean;
  hydrate: (scope: SelectionScope) => Promise<boolean>;
  begin: (action: SelectionAction, excerpt: SelectionExcerpt, scope: SelectionScope) => SelectionOperation | null;
  update: (id: string, scope: SelectionScope, patch: SelectionOperationPatch, expectedRevision?: number) => boolean;
  beginSubmission: (id: string, scope: SelectionScope) => SelectionOperation | null;
  finishSubmission: (id: string, scope: SelectionScope, result: Result) => boolean;
  consumeHandoff: (id: string, scope: SelectionScope, loadedDraftKey: string, apply: () => boolean) => boolean;
  discard: (id: string, scope: SelectionScope) => boolean;
  detachUnknown: (id: string, scope: SelectionScope) => boolean;
  restoreUnknown: (id: string, scope: SelectionScope) => boolean;
  saveDefault: (intent: SelectionCreateIntent, scope: SelectionScope) => Promise<boolean>;
  reset: () => void;
}

/** One recoverable operation per identity. Domain stores remain the draft owners. */
export function createSelectionActionStore(options: {
  storage: StorageAdapter;
  getIdentity: () => Identity | null;
  makeId?: () => string;
}) {
  let hydration = 0;
  let preferenceWrite = 0;
  const consuming = new Set<string>();
  const read = (): Stored => {
    const raw = options.storage.getItem(SELECTION_STORAGE_KEY);
    if (raw === null) return { version: 1, scopes: {} };
    return storedSchema.parse(JSON.parse(raw));
  };
  return create<SelectionActionState>()((set, get) => {
    const current = (scope: SelectionScope) => sameSelectionScope(scope, get().captureScope());
    const owns = (id: string, scope: SelectionScope) => {
      const state = get();
      return current(scope) && state.ready && sameSelectionScope(state.scope, scope) && state.operation?.id === id;
    };
    const persist = (operation: SelectionOperation | null, intent = get().defaultCreateIntent, unresolvedOperations = get().unresolvedOperations): boolean => {
      const scope = get().scope;
      if (!scope || !current(scope)) return false;
      try {
        const data = read();
        data.scopes[selectionScopeKey(scope)] = { operation, defaultCreateIntent: intent, unresolvedOperations };
        options.storage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(data));
        set({ persistenceError: false });
        return true;
      } catch {
        set({ persistenceError: true });
        return false;
      }
    };
    const replace = (operation: SelectionOperation | null) => {
      // A failed device write never discards the only live copy of the draft.
      persist(operation);
      set({ operation });
    };
    return {
      scope: null, ready: false, generation: 0, presentationRevision: 0, operation: null, unresolvedOperations: [],
      defaultCreateIntent: "create_only", preferenceStatus: "idle", persistenceError: false,
      captureScope: (expectedWorkspaceId, expectedViewerId) => {
        const identity = options.getIdentity();
        if (!identity?.server || !identity.viewerId || !identity.workspaceId ||
          (expectedWorkspaceId !== undefined && identity.workspaceId !== expectedWorkspaceId) ||
          (expectedViewerId !== undefined && identity.viewerId !== expectedViewerId)) return null;
        return { ...identity, generation: get().generation };
      },
      isCurrent: current,
      hydrate: async (scope) => {
        if (!current(scope)) return false;
        if (get().ready && sameSelectionScope(get().scope, scope)) return true;
        const token = ++hydration;
        set({ scope, ready: false, operation: null, unresolvedOperations: [], defaultCreateIntent: "create_only", preferenceStatus: "loading" });
        let data: Stored;
        try { data = read(); } catch {
          if (token === hydration && current(scope)) set({ preferenceStatus: "error", persistenceError: true });
          return false;
        }
        await Promise.resolve();
        if (token !== hydration || !current(scope)) return false;
        const saved = data.scopes[selectionScopeKey(scope)];
        const storedOperation = saved?.operation;
        const operation = storedOperation && selectionScopeKey(storedOperation.scope) === selectionScopeKey(scope)
          ? { ...storedOperation, scope, status: storedOperation.status === "submitting" ? "unknown" as const : storedOperation.status }
          : null;
        const unresolvedOperations = (saved?.unresolvedOperations ?? []).filter((record) =>
          record.status === "unknown" && record.id !== operation?.id && selectionScopeKey(record.scope) === selectionScopeKey(scope)
        ).map((record) => ({ ...record, scope }));
        set({ scope, ready: true, operation, unresolvedOperations, defaultCreateIntent: saved?.defaultCreateIntent ?? "create_only", preferenceStatus: "idle", persistenceError: false });
        return true;
      },
      begin: (action, excerpt, scope) => {
        if (!current(scope) || !get().ready || !sameSelectionScope(get().scope, scope) || !excerpt.text.trim()) return null;
        set({ presentationRevision: get().presentationRevision + 1 });
        if (get().operation) return get().operation;
        const id = options.makeId?.() ?? crypto.randomUUID();
        const operation: SelectionOperation = {
          id, action, scope: { ...scope }, excerpt: { ...excerpt, source: { ...excerpt.source } },
          draftKey: `selection:${id}`, revision: 0, status: "draft", execution: "none", handoff: "pending",
        };
        replace(operation);
        return operation;
      },
      update: (id, scope, patch, expectedRevision) => {
        if (!owns(id, scope)) return false;
        const operation = get().operation!;
        if ((expectedRevision !== undefined && operation.revision !== expectedRevision) ||
          (patch.targetId !== undefined && operation.status !== "draft")) return false;
        replace({ ...operation, ...patch, revision: operation.revision + 1 });
        return true;
      },
      beginSubmission: (id, scope) => {
        if (!owns(id, scope) || get().operation?.status !== "draft") return null;
        const operation: SelectionOperation = { ...get().operation!, status: "submitting", revision: get().operation!.revision + 1 };
        // A request may leave this device only after reload can recover its
        // in-flight marker as unknown, even if saving the response later fails.
        if (!persist(operation)) return null;
        set({ operation });
        return operation;
      },
      finishSubmission: (id, scope, result) => {
        if (!owns(id, scope)) return false;
        const operation = get().operation!;
        if (operation.status !== "submitting" && operation.status !== "unknown") return false;
        if (operation.status === "unknown" && result.status === "draft") return false;
        replace({ ...operation, ...result, revision: operation.revision + 1 });
        return true;
      },
      consumeHandoff: (id, scope, loadedDraftKey, apply) => {
        if (!owns(id, scope) || consuming.has(id)) return false;
        const operation = get().operation!;
        const targetKey = operation.action === "quote" ? operation.targetId : operation.draftKey;
        if (operation.handoff !== "pending" || loadedDraftKey !== targetKey || operation.status !== "draft") return false;
        consuming.add(id);
        let applied: boolean;
        try { applied = apply(); } finally { consuming.delete(id); }
        if (!applied || !owns(id, scope) || get().operation?.revision !== operation.revision) return false;
        replace({ ...operation, handoff: "consumed", status: operation.action === "quote" ? "saved" : operation.status, revision: operation.revision + 1 });
        return true;
      },
      discard: (id, scope) => {
        if (!owns(id, scope) || get().operation?.status === "submitting" || get().operation?.status === "unknown") return false;
        replace(null);
        return true;
      },
      detachUnknown: (id, scope) => {
        if (!owns(id, scope) || get().operation?.status !== "unknown") return false;
        const records = [...get().unresolvedOperations.filter((record) => record.id !== id), get().operation!];
        // Do not release the sole active recovery copy if the device write fails.
        if (!persist(null, get().defaultCreateIntent, records)) return false;
        set({ operation: null, unresolvedOperations: records });
        return true;
      },
      restoreUnknown: (id, scope) => {
        if (!current(scope) || !get().ready || !sameSelectionScope(get().scope, scope) || get().operation) return false;
        const record = get().unresolvedOperations.find((item) => item.id === id);
        if (!record) return false;
        const remaining = get().unresolvedOperations.filter((item) => item.id !== id);
        if (!persist(record, get().defaultCreateIntent, remaining)) return false;
        set({ operation: record, unresolvedOperations: remaining, presentationRevision: get().presentationRevision + 1 });
        return true;
      },
      saveDefault: async (intent, scope) => {
        if (!current(scope) || !get().ready || !sameSelectionScope(scope, get().scope) || !intentSchema.safeParse(intent).success) return false;
        const token = ++preferenceWrite;
        set({ preferenceStatus: "saving" });
        await Promise.resolve();
        if (token !== preferenceWrite || !current(scope) || !sameSelectionScope(scope, get().scope)) return false;
        if (!persist(get().operation, intent)) { set({ preferenceStatus: "error" }); return false; }
        set({ defaultCreateIntent: intent, preferenceStatus: "idle" });
        return true;
      },
      reset: () => {
        hydration++; preferenceWrite++;
        set({ scope: null, ready: false, generation: get().generation + 1, presentationRevision: 0, operation: null, unresolvedOperations: [], defaultCreateIntent: "create_only", preferenceStatus: "idle", persistenceError: false });
      },
    };
  });
}
