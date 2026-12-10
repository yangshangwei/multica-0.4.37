"use client";

import { BellRing, Clock } from "lucide-react";
import { useWorkspaceId } from "@multica/core/hooks";
import { isIssueReminderDue, useIssueReminder } from "@multica/core/issues/reminders";
import { cn } from "@multica/ui/lib/utils";
import { useT } from "../../i18n";
import { formatInboxReminderTime } from "../../inbox/components/inbox-reminder-time";

export function IssueReminderBadge({
  issueId,
  className,
}: {
  issueId: string;
  className?: string;
}) {
  const wsId = useWorkspaceId();
  const reminder = useIssueReminder(wsId, issueId);
  const { t, i18n } = useT("issues");

  if (!reminder) return null;

  const due = isIssueReminderDue(reminder);
  const label = due
    ? t(($) => $.reminder.due_label)
    : formatInboxReminderTime(reminder.remind_at, i18n?.language ?? "en");

  return (
    <span
      data-slot="issue-reminder-badge"
      data-reminder-due={due ? "true" : "false"}
      title={reminder.note || undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-micro tabular-nums",
        due
          ? "bg-warning/20 font-medium text-warning-foreground"
          : "bg-warning/15 font-medium text-warning-foreground",
        className,
      )}
    >
      {due ? <BellRing className="size-3 shrink-0" /> : <Clock className="size-3 shrink-0" />}
      <span>{label}</span>
    </span>
  );
}
