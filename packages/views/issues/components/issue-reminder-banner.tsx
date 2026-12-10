"use client";

import { BellRing, Clock, X } from "lucide-react";
import type { IssueReminder } from "@multica/core/types";
import { isIssueReminderDue } from "@multica/core/issues/reminders";
import { Button } from "@multica/ui/components/ui/button";
import { cn } from "@multica/ui/lib/utils";
import { useT } from "../../i18n";
import { formatInboxReminderTime } from "../../inbox/components/inbox-reminder-time";

export interface IssueReminderBannerProps {
  /** Ordinary issue personal reminder. */
  reminder?: IssueReminder | null;
  /** Inbox snooze context when embedded inside InboxPage. */
  inboxSnooze?: {
    snoozedUntil?: string | null;
    snoozeNote?: string | null;
    onEdit: (anchor: HTMLElement) => void;
  };
  busy?: boolean;
  onEdit?: (anchor: HTMLElement) => void;
  onClear?: () => void;
  className?: string;
}

export function IssueReminderBanner({
  reminder,
  inboxSnooze,
  busy = false,
  onEdit,
  onClear,
  className,
}: IssueReminderBannerProps) {
  const { t, i18n } = useT("issues");
  const { t: tInbox } = useT("inbox");
  const locale = i18n?.language ?? "en";

  if (inboxSnooze) {
    const hasSnoozeTime = Boolean(inboxSnooze.snoozedUntil);
    const note = inboxSnooze.snoozeNote?.trim() ?? "";
    if (!hasSnoozeTime && !note) return null;

    return (
      <div
        role="status"
        data-slot="issue-reminder-banner"
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-body text-foreground",
          className,
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Clock className="size-4 shrink-0 text-warning-foreground" />
          <div className="min-w-0 flex-1 text-body">
            <span className="font-medium tabular-nums text-warning-foreground">
              {hasSnoozeTime
                ? tInbox(($) => $.snooze.remind_at, {
                    time: formatInboxReminderTime(inboxSnooze.snoozedUntil!, locale),
                  })
                : tInbox(($) => $.snooze.reminder)}
            </span>
            {note && (
              <span className="text-foreground"> · {note}</span>
            )}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={(event) => inboxSnooze.onEdit(event.currentTarget)}
          className="h-7 [@media(pointer:coarse)]:min-h-11 shrink-0 px-2 text-caption text-warning-foreground hover:bg-warning/20"
        >
          {tInbox(($) => $.snooze.change_time)}
        </Button>
      </div>
    );
  }

  if (!reminder) return null;

  const due = isIssueReminderDue(reminder);
  const formattedTime = formatInboxReminderTime(reminder.remind_at, locale);
  const note = reminder.note?.trim() ?? "";

  return (
    <div
      role="status"
      data-slot="issue-reminder-banner"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-body text-foreground",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {due ? (
          <BellRing className="size-4 shrink-0 text-warning-foreground" />
        ) : (
          <Clock className="size-4 shrink-0 text-warning-foreground" />
        )}
        <div className="min-w-0 flex-1 text-body">
          <span className="font-medium tabular-nums text-warning-foreground">
            {due
              ? t(($) => $.reminder.due_label)
              : t(($) => $.reminder.banner_scheduled, { time: formattedTime })}
          </span>
          {note && <span className="text-foreground"> · {note}</span>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {onEdit && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={(event) => onEdit(event.currentTarget)}
            className="h-7 [@media(pointer:coarse)]:min-h-11 px-2 text-caption text-warning-foreground hover:bg-warning/20"
          >
            {t(($) => $.reminder.edit)}
          </Button>
        )}
        {onClear && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            aria-label={t(($) => $.reminder.clear)}
            title={t(($) => $.reminder.clear)}
            onClick={onClear}
            className="size-7 [@media(pointer:coarse)]:size-11 text-muted-foreground hover:bg-warning/20 hover:text-foreground"
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
