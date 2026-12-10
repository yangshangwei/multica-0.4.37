import { useMemo } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { IssueReminder, IssueReminderFilter } from "../types";

export const issueReminderKeys = {
  all: (wsId: string) => ["issues", wsId, "reminders"] as const,
};

export function issueRemindersListOptions(wsId: string) {
  return queryOptions({
    queryKey: issueReminderKeys.all(wsId),
    queryFn: async () => {
      const res = await api.listMyIssueReminders({ workspaceId: wsId });
      return res.reminders;
    },
    enabled: Boolean(wsId),
    staleTime: 30_000,
  });
}

export function isIssueReminderDue(reminder: IssueReminder, now = new Date()): boolean {
  if (reminder.reminded_at !== null) return true;
  const ts = Date.parse(reminder.remind_at);
  return Number.isFinite(ts) && ts <= now.getTime();
}

export function isIssueReminderToday(reminder: IssueReminder, now = new Date()): boolean {
  const date = new Date(reminder.remind_at);
  if (!Number.isFinite(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function matchesIssueReminderFilter(
  reminder: IssueReminder | undefined | null,
  filter: IssueReminderFilter | null,
  now = new Date(),
): boolean {
  if (!filter) return true;
  if (!reminder) return false;
  if (filter === "has_reminder") return true;
  if (filter === "due") return isIssueReminderDue(reminder, now);
  if (filter === "today") return isIssueReminderToday(reminder, now);
  return true;
}

export function upsertIssueReminderInList(
  list: readonly IssueReminder[] | undefined,
  issueId: string,
  reminder: IssueReminder | null,
): IssueReminder[] {
  const base = (list ?? []).filter((r) => r.issue_id !== issueId);
  if (!reminder) return base;
  return [...base, reminder].sort(
    (a, b) => Date.parse(a.remind_at) - Date.parse(b.remind_at),
  );
}

export function useIssueRemindersMap(wsId: string): Map<string, IssueReminder> {
  const { data } = useQuery(issueRemindersListOptions(wsId));
  return useMemo(() => {
    const map = new Map<string, IssueReminder>();
    if (!data) return map;
    for (const r of data) {
      map.set(r.issue_id, r);
    }
    return map;
  }, [data]);
}

export function useIssueReminder(wsId: string, issueId: string): IssueReminder | null {
  const map = useIssueRemindersMap(wsId);
  return map.get(issueId) ?? null;
}

export function useSetIssueReminder(wsId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, remindAt, note }: { issueId: string; remindAt: string; note?: string }) =>
      api.setIssueReminder(issueId, remindAt, { workspaceId: wsId, note }),
    onMutate: async ({ issueId, remindAt, note }) => {
      const key = issueReminderKeys.all(wsId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<IssueReminder[]>(key);
      const nowIso = new Date().toISOString();
      const optimistic: IssueReminder = {
        id: `optimistic:${issueId}`,
        workspace_id: wsId,
        user_id: "",
        issue_id: issueId,
        remind_at: remindAt,
        note: note?.trim() ?? "",
        reminded_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      qc.setQueryData<IssueReminder[]>(key, (old) =>
        upsertIssueReminderInList(old, issueId, optimistic),
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(issueReminderKeys.all(wsId), ctx.previous);
      }
    },
    onSuccess: (saved) => {
      qc.setQueryData<IssueReminder[]>(issueReminderKeys.all(wsId), (old) =>
        upsertIssueReminderInList(old, saved.issue_id, saved),
      );
    },
  });
}

export function useClearIssueReminder(wsId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId }: { issueId: string }) =>
      api.clearIssueReminder(issueId, { workspaceId: wsId }),
    onMutate: async ({ issueId }) => {
      const key = issueReminderKeys.all(wsId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<IssueReminder[]>(key);
      qc.setQueryData<IssueReminder[]>(key, (old) =>
        upsertIssueReminderInList(old, issueId, null),
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(issueReminderKeys.all(wsId), ctx.previous);
      }
    },
  });
}
