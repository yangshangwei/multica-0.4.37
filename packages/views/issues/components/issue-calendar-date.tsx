import { dateOnlyToUTCDate } from "@multica/core/issues/date";
import { useLocale } from "../../i18n";

function dateFormats(locale: string) {
  const monthDay = { month: "short", day: "numeric", timeZone: "UTC" } as const;
  return {
    short: new Intl.DateTimeFormat(locale, monthDay),
    withYear: new Intl.DateTimeFormat(locale, { ...monthDay, year: "numeric" }),
    full: new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }),
  };
}

// A board can show hundreds of dates. Reuse formatters across its rows.
const byLocale = new Map<string, ReturnType<typeof dateFormats>>();

export function IssueCalendarDate({ value }: { value: string }) {
  const locale = useLocale();
  const date = dateOnlyToUTCDate(value);
  if (!date) return null;
  let formats = byLocale.get(locale);
  if (!formats) {
    formats = dateFormats(locale);
    byLocale.set(locale, formats);
  }
  const format = date.getUTCFullYear() === new Date().getFullYear() ? formats.short : formats.withYear;
  return (
    <time dateTime={date.toISOString().slice(0, 10)} title={formats.full.format(date)}>
      {format.format(date)}
    </time>
  );
}
