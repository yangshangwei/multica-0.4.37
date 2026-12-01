import { defaultStorage } from "../platform/storage";
import type { StorageAdapter } from "../types/storage";

// Retired stage intents are never read into a form or replayed. Keep their
// original bytes while authorized; session/access cleanup still protects them.
const prefix = "multica_collaboration_stage:";
type Scope = { server: string; userId: string };
function tuple(key: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(decodeURIComponent(key.slice(prefix.length).split(":", 1)[0] ?? ""));
    return Array.isArray(value) ? value : null;
  } catch { return null; }
}

export function clearCollaborationStageIntents(storage: StorageAdapter = defaultStorage, scope?: Scope & { issueId: string }): void {
  try {
    for (const key of storage.keys?.() ?? []) {
      if (!key.startsWith(prefix)) continue;
      if (!scope) { storage.removeItem(key); continue; }
      const identity = tuple(key);
      if (!identity || identity[0] !== scope.server || identity[1] !== scope.userId.toLowerCase() || identity[2] !== "issue" || identity[3] !== scope.issueId.toLowerCase()) continue;
      try {
        const value: unknown = JSON.parse(storage.getItem(key) ?? "null");
        if (typeof value !== "object" || value === null) { storage.removeItem(key); continue; }
        // Only content-free identity survives object denial. No client can
        // infer that an old operation succeeded from this local record.
        const intent = value as Record<string, unknown>;
        const encoded = JSON.stringify({ version: 1, recoveryOnly: true, scope: intent.scope, target: intent.target,
          requestId: intent.requestId, action: intent.action, createdAt: intent.createdAt });
        storage.setItem(key, encoded);
        if (storage.getItem(key) !== encoded) storage.removeItem(key);
      } catch { storage.removeItem(key); }
    }
  } catch { /* Storage remains isolated by server and account. */ }
}

export function retainCollaborationStageIntentScope(scope: Scope, storage: StorageAdapter = defaultStorage): void {
  try {
    for (const key of storage.keys?.() ?? []) {
      if (!key.startsWith(prefix)) continue;
      const identity = tuple(key);
      if (!identity || identity[0] !== scope.server || identity[1] !== scope.userId.toLowerCase()) storage.removeItem(key);
    }
  } catch { /* Retired records have no replay or display path. */ }
}
