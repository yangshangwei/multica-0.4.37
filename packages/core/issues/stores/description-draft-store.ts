import { useSyncExternalStore, useMemo } from "react";
import { defaultStorage } from "../../platform/storage";
import type { StorageAdapter } from "../../types/storage";

export interface IssueDescriptionDraft {
  markdown: string;
  baseMarkdown: string;
  attachments: { id: string; url: string }[];
}

const prefix = "multica_issue_description_draft:";
// A storage error cannot prevent an online save. Null masks a stale stored
// copy if removing an acknowledged draft fails.
const volatile = new Map<string, string | null>();
const listeners = new Set<() => void>();
let session = 0;
export const descriptionDraftSession = () => session;

export function issueDescriptionDraftKey(server: string, user: string, workspace: string, issue: string) {
  return prefix + JSON.stringify([server, user, workspace, issue]);
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function decode(raw: string | null): IssueDescriptionDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value?.markdown === "string" && typeof value.baseMarkdown === "string" &&
      Array.isArray(value.attachments) && value.attachments.every((a: { id?: unknown; url?: unknown } | null) =>
        typeof a?.id === "string" && typeof a.url === "string")) return value;
  } catch { /* Ignore invalid local records. */ }
  return null;
}

function readRaw(key: string) {
  if (volatile.has(key)) return volatile.get(key) ?? null;
  try { return defaultStorage.getItem(key); }
  catch { return null; }
}

export function isIssueDescriptionDraftVolatile(key: string) {
  return volatile.has(key);
}

export function useIssueDescriptionDraft(key: string) {
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => null);
  return useMemo(() => decode(raw), [raw]);
}

export function setIssueDescriptionDraft(key: string, value: IssueDescriptionDraft | null) {
  const raw = value ? JSON.stringify(value) : null;
  try {
    if (raw === null) defaultStorage.removeItem(key);
    else defaultStorage.setItem(key, raw);
    volatile.delete(key);
  } catch {
    volatile.set(key, raw);
  }
  notify();
}

export function getIssueDescriptionDraft(key: string) {
  return decode(readRaw(key));
}

export function clearIssueDescriptionDrafts(storage: StorageAdapter = defaultStorage) {
  session++;
  saves.clear();
  volatile.clear();
  try {
    for (const key of storage.keys?.() ?? []) {
      if (key.startsWith(prefix)) storage.removeItem(key);
    }
  } catch { /* Storage can be unavailable. Keys are isolated by server and account. */ }
  notify();
}

// The same issue can be reopened before its previous editor's request settles.
// Each editor joins the outstanding save. Only the submitted draft is acknowledged.
const saves = new Map<string, Promise<void>>();

export function saveIssueDescriptionDraft(
  key: string,
  send: (draft: IssueDescriptionDraft) => Promise<void>,
): Promise<void> {
  const active = saves.get(key);
  if (active) return active;
  const initial = getIssueDescriptionDraft(key);
  if (!initial) return Promise.resolve();
  const capturedSession = session;
  const save = (async () => {
    try {
      let submitted: IssueDescriptionDraft = initial;
      while (true) {
        await send(submitted);
        if (session !== capturedSession) return;
        const latest = getIssueDescriptionDraft(key);
        if (!latest) return;
        if (JSON.stringify(latest) === JSON.stringify(submitted)) {
          setIssueDescriptionDraft(key, null);
          return;
        }
        // The server may append late channel media. Keep the client's submitted
        // markdown as the next base so the server can preserve that media again.
        submitted = { ...latest, baseMarkdown: submitted.markdown };
        setIssueDescriptionDraft(key, submitted);
      }
    } finally {
      if (session === capturedSession) saves.delete(key);
    }
  })();
  saves.set(key, save);
  return save;
}
