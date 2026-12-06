import csvTemplate from "./triage-csv-template.json";

/** Keep browser-side checks aligned with the strict date-only API contract. */
export function isValidTriageDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!yearText || !monthText || !dayText || month < 1 || month > 12 || day < 1) {
    return false;
  }
  // Date.UTC treats years below 100 as 1900-based, unlike Go's time.Parse.
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
  ][month - 1]!;
  return day <= daysInMonth;
}

export function decodeTriageCsv(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  // A BOM declares the encoding; malformed content must never fall back.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le", { fatal: true }).decode(buffer);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be", { fatal: true }).decode(buffer);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch (error) {
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      throw error;
    }
    // Excel and WPS may export BOM-less GBK, a subset of GB18030.
    return new TextDecoder("gb18030", { fatal: true }).decode(buffer);
  }
}

// Canonical mapping targets accepted by server/internal/triagecsv. The
// downloadable template covers every one; its Go test pins the alias table.
export const TRIAGE_CSV_FIELDS = [
  "title",
  "description",
  "priority",
  "labels",
  "project",
  "assignee",
  "start_date",
  "due_date",
  "source_url",
  "external_id",
] as const;
export type TriageCsvField = (typeof TRIAGE_CSV_FIELDS)[number];

// RFC 4180 with CRLF rows, which Excel and WPS open without merging lines.
export function formatTriageCsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((cells) =>
      cells
        .map((cell) =>
          /[",\r\n]|^\s|\s$/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell,
        )
        .join(","),
    )
    .join("\r\n")
    .concat("\r\n");
}

export function triageCsvTemplate(locale: string) {
  const variant = locale.startsWith("zh")
    ? csvTemplate.locales["zh-Hans"]
    : csvTemplate.locales.en;
  return {
    filename: variant.filename,
    headers: variant.headers,
    // The BOM makes spreadsheet apps detect UTF-8; import strips it.
    csv: "\uFEFF" + formatTriageCsv([variant.headers, ...variant.rows]),
  };
}

export function saveTriageCsv(csv: BlobPart, filename: string) {
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function duplicateReference(
  value: string,
  workspaceSlug: string,
): string {
  const input = value.trim();
  let reference = input;
  if (input.includes("/")) {
    const url = new URL(input, "https://multica.invalid");
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      parts.length !== 3 ||
      parts[0] !== workspaceSlug ||
      parts[1] !== "issues"
    ) {
      throw new Error("invalid_duplicate_link");
    }
    reference = parts[2]!;
  }
  if (!/^[a-z\d]{1,10}-[1-9]\d*$/i.test(reference) &&
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(reference)) {
    throw new Error("invalid_duplicate_link");
  }
  return reference;
}

export function snoozePresets(now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const week = new Date(now);
  // Next Monday is always in the following calendar week.
  week.setDate(now.getDate() + (now.getDay() === 0 ? 1 : 8 - now.getDay()));
  week.setHours(9, 0, 0, 0);
  return { hour: new Date(now.getTime() + 3600000), tomorrow, week };
}

export function nextTriageSelection(ids: string[], current: string): string {
  const index = ids.indexOf(current);
  return ids[index + 1] ?? ids[index - 1] ?? "";
}

export const TRIAGE_CONTROL =
  "min-h-11 md:min-h-8 [@media(pointer:coarse)]:min-h-11";

export const TRIAGE_HISTORY_ACTIONS = [
  "accept",
  "accept_and_execute",
  "reject",
  "duplicate",
  "snooze",
  "unsnooze",
  "reopen",
  "assign_reviewer",
] as const;

export const TRIAGE_HISTORY_FILTER_KEYS = [
  "q",
  "source",
  "result",
  "processed_by",
  "processed_after",
  "processed_before",
] as const;

export type TriageHistoryFilter = {
  key: (typeof TRIAGE_HISTORY_FILTER_KEYS)[number];
  value: string;
};

export function triageHistoryFilters(
  params: URLSearchParams,
): TriageHistoryFilter[] {
  return TRIAGE_HISTORY_FILTER_KEYS.flatMap((key) => {
    const value = params.get(key);
    return value ? [{ key, value }] : [];
  });
}

export const TRIAGE_HISTORY_FIELDS = [
  "title",
  "description",
  "status",
  "priority",
  "project_id",
  "assignee_id",
  "labels",
  "start_date",
  "due_date",
  "admission_status",
  "reviewer_id",
  "snoozed_until",
  "duplicate_identifier",
  "candidate_project_id",
  "candidate_assignee_id",
] as const;
export type TriageHistoryField = (typeof TRIAGE_HISTORY_FIELDS)[number];

function snapshotFields(
  snapshot: Record<string, unknown>,
): Record<string, unknown> {
  const issue = snapshot.issue;
  return {
    ...snapshot,
    ...(issue !== null && typeof issue === "object" && !Array.isArray(issue)
      ? issue
      : {}),
  };
}

export function triageSnapshotChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  const previous = snapshotFields(before);
  const next = snapshotFields(after);
  return TRIAGE_HISTORY_FIELDS.flatMap((field) =>
    JSON.stringify(previous[field] ?? null) ===
    JSON.stringify(next[field] ?? null)
      ? []
      : [{ field, before: previous[field], after: next[field] }],
  );
}
