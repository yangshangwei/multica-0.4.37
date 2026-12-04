// @vitest-environment node
import type { CollaborationActivityEntry } from "@multica/core/collaboration";
import { describe, expect, it } from "vitest";
import { groupActivityDays, selectActivityEntries } from "./activity-presentation";

function event(id: string, created_at: string, kind: CollaborationActivityEntry["kind"] = "created"): CollaborationActivityEntry {
  return { id, issue_id: "issue", event_seq: id, kind, actor: null, created_at, details_available: false, target: null, handoff: null, comment_id: null, changes: [], stage: undefined, information_repair: undefined };
}

describe("loaded collaboration activity", () => {
  it("retains sequence order and equal timestamps without coercing large event sequences", () => {
    const entries = [event("9007199254740993", "2026-12-04T10:00:00Z"), event("9007199254740992", "2026-12-04T10:00:00Z"), event("1", "2026-12-05T10:00:00Z")];
    expect(selectActivityEntries(entries, "all", "newest")).toEqual(entries);
    expect(selectActivityEntries(entries, "all", "oldest")).toEqual([...entries].reverse());
    expect(entries[0]?.id).toBe("9007199254740993");
  });

  it("deduplicates overlapping pages by exact identity before filtering and preserves refreshed payloads", () => {
    const original = event("3", "2026-12-04T10:00:00Z", "comment_created");
    const updated = { ...original, actor: { user_id: "user", name: "Updated name", avatar_url: "", external: false } };
    const entries = [original, event("2", "2026-12-04T09:00:00Z", "completed"), updated];
    expect(selectActivityEntries(entries, "all", "newest")).toEqual([updated, entries[1]]);
    expect(selectActivityEntries(entries, "discussion", "newest")).toEqual([updated]);
  });

  it("keeps every kind in All and limits the other filters to their stated event families", () => {
    const handoffs: CollaborationActivityEntry["kind"][] = ["transferred", "information_requested", "information_returned", "information_repaired", "acceptance_submitted"];
    const statuses: CollaborationActivityEntry["kind"][] = ["status_changed", "completed", "cancelled", "reopened"];
    const discussions: CollaborationActivityEntry["kind"][] = ["comment_created", "comment_edited", "comment_deleted", "discussion_comment_resolve", "discussion_comment_unresolve", "discussion_comment_add_reaction", "discussion_comment_remove_reaction", "discussion_issue_add_reaction", "discussion_issue_remove_reaction"];
    const kinds: CollaborationActivityEntry["kind"][] = [...handoffs, ...statuses, ...discussions, "participant_added", "stage_advanced", "issue_edited", "other"];
    const entries = kinds.map((kind, index) => event(String(index), "2026-12-04T10:00:00Z", kind));
    expect(selectActivityEntries(entries, "all", "newest")).toHaveLength(kinds.length);
    expect(selectActivityEntries(entries, "handoffs", "newest").map(e => e.kind)).toEqual(handoffs);
    expect(selectActivityEntries(entries, "status", "newest").map(e => e.kind)).toEqual(statuses);
    expect(selectActivityEntries(entries, "discussion", "newest").map(e => e.kind)).toEqual(discussions);
  });
});

describe("activity display days", () => {
  it("uses the same local clock for calendar groups and full timestamps", () => {
    const entries = [event("3", "2026-12-04T16:01:02Z"), event("2", "2026-12-04T16:00:00Z"), event("1", "2026-12-04T15:59:59Z")];
    const groups = groupActivityDays(entries, "zh-Hans", "Asia/Shanghai");
    expect(groups.map(g => g.label)).toEqual(["2026年12月5日", "2026年12月4日"]);
    expect(groups[0]?.events.map(e => e.entry.id)).toEqual(["3", "2"]);
    expect(groups[0]?.events[0]?.time).toBe("00:01");
    expect(groups[0]?.events[0]?.fullTime).toContain("00:01:02");
    expect(groups[0]?.events[0]?.fullTime).toContain("GMT+8");
  });

  it("preserves adjacent order, locale-independent day keys and stable keys on prepend", () => {
    const entries = [event("3", "2026-12-04T10:00:00Z"), event("2", "2026-12-03T10:00:00Z"), event("1", "2026-12-04T09:00:00Z")];
    const en = groupActivityDays(entries, "en", "UTC");
    const zh = groupActivityDays(entries, "zh-Hans", "UTC");
    expect(en.map(g => g.key)).toEqual(zh.map(g => g.key));
    expect(new Set(en.map(g => g.key)).size).toBe(3);
    expect(en.flatMap(g => g.events.map(e => e.entry))).toEqual(entries);
    expect(groupActivityDays([event("4", "2026-12-04T11:00:00Z"), ...entries], "en", "UTC").map(g => g.key)).toEqual(en.map(g => g.key));
  });

  it("retains repeated daylight-saving times and handles invalid dates without throwing", () => {
    const groups = groupActivityDays([event("2", "2026-11-01T06:30:00Z"), event("1", "2026-11-01T05:30:00Z")], "en", "America/New_York");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.events.map(e => e.time)).toEqual(["01:30 AM", "01:30 AM"]);
    expect(groups[0]?.events[0]?.fullTime).toContain("EST");
    expect(groups[0]?.events[1]?.fullTime).toContain("EDT");
    expect(groupActivityDays([event("bad", "bad")], "en")[0]).toMatchObject({ label: null, events: [{ time: null, fullTime: null }] });
    expect(groupActivityDays([], "en")).toEqual([]);
    const local = [event("1", "2026-12-04T23:00:00Z")];
    expect(groupActivityDays(local, "en")).toEqual(groupActivityDays(local, "en", Intl.DateTimeFormat().resolvedOptions().timeZone));
  });
});
