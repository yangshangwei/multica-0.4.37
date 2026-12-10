import { describe, expect, it } from "vitest";
import type { IssueReminder } from "../types";
import {
  isIssueReminderDue,
  isIssueReminderToday,
  matchesIssueReminderFilter,
  upsertIssueReminderInList,
} from "./reminders";

function makeReminder(overrides: Partial<IssueReminder> = {}): IssueReminder {
  return {
    id: "rem-1",
    workspace_id: "ws-1",
    user_id: "user-1",
    issue_id: "issue-1",
    remind_at: "2026-12-10T10:00:00.000Z",
    reminded_at: null,
    created_at: "2026-12-10T01:00:00.000Z",
    updated_at: "2026-12-10T01:00:00.000Z",
    ...overrides,
  };
}

describe("issue reminders helpers", () => {
  const now = new Date("2026-12-10T09:00:00.000Z");

  it("detects due reminders by reminded_at or past remind_at", () => {
    expect(isIssueReminderDue(makeReminder({ remind_at: "2026-12-10T10:00:00.000Z" }), now)).toBe(false);
    expect(isIssueReminderDue(makeReminder({ remind_at: "2026-12-10T08:59:00.000Z" }), now)).toBe(true);
    expect(
      isIssueReminderDue(
        makeReminder({ remind_at: "2026-12-11T10:00:00.000Z", reminded_at: "2026-12-10T08:00:00.000Z" }),
        now,
      ),
    ).toBe(true);
  });

  it("detects reminders scheduled for today in local time", () => {
    const localToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0);
    const localTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
    expect(isIssueReminderToday(makeReminder({ remind_at: localToday.toISOString() }), now)).toBe(true);
    expect(isIssueReminderToday(makeReminder({ remind_at: localTomorrow.toISOString() }), now)).toBe(false);
  });

  it("matches reminder filter modes accurately", () => {
    const futureToday = makeReminder({
      remind_at: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 0, 0).toISOString(),
    });
    const due = makeReminder({ remind_at: "2026-12-09T09:00:00.000Z" });

    expect(matchesIssueReminderFilter(null, null, now)).toBe(true);
    expect(matchesIssueReminderFilter(null, "has_reminder", now)).toBe(false);
    expect(matchesIssueReminderFilter(futureToday, "has_reminder", now)).toBe(true);
    expect(matchesIssueReminderFilter(futureToday, "today", now)).toBe(true);
    expect(matchesIssueReminderFilter(futureToday, "due", now)).toBe(false);
    expect(matchesIssueReminderFilter(due, "due", now)).toBe(true);
  });

  it("upserts and removes reminders sorted by remind_at", () => {
    const r1 = makeReminder({ id: "r1", issue_id: "i1", remind_at: "2026-12-12T09:00:00.000Z" });
    const r2 = makeReminder({ id: "r2", issue_id: "i2", remind_at: "2026-12-11T09:00:00.000Z" });
    const added = upsertIssueReminderInList([r1], "i2", r2);
    expect(added.map((r) => r.issue_id)).toEqual(["i2", "i1"]);

    const updatedR1 = makeReminder({ id: "r1", issue_id: "i1", remind_at: "2026-12-10T12:00:00.000Z" });
    const updated = upsertIssueReminderInList(added, "i1", updatedR1);
    expect(updated.map((r) => r.issue_id)).toEqual(["i1", "i2"]);

    const cleared = upsertIssueReminderInList(updated, "i1", null);
    expect(cleared.map((r) => r.issue_id)).toEqual(["i2"]);
  });
});
