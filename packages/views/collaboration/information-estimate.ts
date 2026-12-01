import { CollaborationInformationEstimateSchema } from "@multica/core/collaboration";

/** Display an instant in the device time zone without changing the retained value. */
export function informationEstimateLocalValue(value: string): string {
  if (!CollaborationInformationEstimateSchema.safeParse(value).success) return value;
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  const minute = `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.getSeconds() === 0 && date.getMilliseconds() === 0) return minute;
  const fraction = date.getMilliseconds() ? `.${String(date.getMilliseconds()).padStart(3, "0")}` : "";
  return `${minute}:${pad(date.getSeconds())}${fraction}`;
}

/** A local input is not an instant until all fields describe a real local time. */
export function informationEstimateFromLocal(value: string): string | null {
  if (value === "") return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) return null;
  const date = new Date(value);
  // Reject calendar rollover and nonexistent DST times rather than silently
  // moving the user's selection. Repeated wall times use the first occurrence.
  if (date.getFullYear() !== Number(match[1]) || date.getMonth() + 1 !== Number(match[2]) ||
    date.getDate() !== Number(match[3]) || date.getHours() !== Number(match[4]) ||
    date.getMinutes() !== Number(match[5]) || date.getSeconds() !== Number(match[6] ?? 0) ||
    date.getMilliseconds() !== Number((match[7] ?? "").padEnd(3, "0"))) return null;
  return date.toISOString();
}
