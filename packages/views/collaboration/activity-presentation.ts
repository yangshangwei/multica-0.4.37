import type { CollaborationActivityEntry } from "@multica/core/collaboration";
import { formatInTimeZone } from "../common/format-in-time-zone";

export const ACTIVITY_FILTERS = ["all", "handoffs", "status", "discussion"] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];
export type ActivityOrder = "newest" | "oldest";

function matchesFilter(kind: CollaborationActivityEntry["kind"], filter: ActivityFilter): boolean {
  switch (filter) {
    case "all": return true;
    case "handoffs": return ["transferred", "information_requested", "information_returned", "information_repaired", "acceptance_submitted"].includes(kind);
    case "status": return ["status_changed", "completed", "cancelled", "reopened"].includes(kind);
    case "discussion": return kind.startsWith("comment_") || kind.startsWith("discussion_");
  }
}

/** The API sequence is authoritative, including equal or nonmonotonic timestamps. */
export function selectActivityEntries(entries: readonly CollaborationActivityEntry[], filter: ActivityFilter, order: ActivityOrder): CollaborationActivityEntry[] {
  const selected = [...new Map(entries.map(entry => [entry.id, entry])).values()].filter(entry => matchesFilter(entry.kind, filter));
  return order === "oldest" ? selected.reverse() : selected;
}

export interface ActivityDay {
  key: string;
  day: string | null;
  label: string | null;
  events: { entry: CollaborationActivityEntry; time: string | null; fullTime: string | null }[];
}

/** Group adjacent records only; a day key must survive a newly prepended event. */
export function groupActivityDays(entries: readonly CollaborationActivityEntry[], locale: string, timeZone?: string): ActivityDay[] {
  const groups: ActivityDay[] = [];
  const occurrences = new Map<string | null, number>();
  const dateOptions: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric", hour: undefined, minute: undefined };
  for (const entry of entries) {
    const valid = !Number.isNaN(new Date(entry.created_at).getTime());
    const day = valid ? formatInTimeZone(entry.created_at, timeZone, "en-CA", { ...dateOptions, month: "2-digit", day: "2-digit", calendar: "gregory", numberingSystem: "latn" }) : null;
    let group = groups.at(-1);
    if (!group || group.day !== day) {
      const occurrence = occurrences.get(day) ?? 0;
      occurrences.set(day, occurrence + 1);
      group = { key: `${day ?? "unknown"}-${occurrence}`, day, label: valid ? formatInTimeZone(entry.created_at, timeZone, locale, dateOptions) : null, events: [] };
      groups.push(group);
    }
    group.events.push({
      entry,
      time: valid ? formatInTimeZone(entry.created_at, timeZone, locale, { month: undefined, day: undefined }) : null,
      fullTime: valid ? formatInTimeZone(entry.created_at, timeZone, locale, { year: "numeric", month: "long", second: "2-digit", timeZoneName: "short" }) : null,
    });
  }
  return groups;
}
