"use client";

import { useMemo } from "react";
import { BellRing, Check, Clock, X } from "lucide-react";
import type { IssueReminderFilter } from "@multica/core/types";
import { useWorkspaceId } from "@multica/core/hooks";
import {
  isIssueReminderDue,
  isIssueReminderToday,
  useIssueRemindersMap,
} from "@multica/core/issues/reminders";
import { useViewStore } from "@multica/core/issues/stores/view-store-context";
import { Button } from "@multica/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@multica/ui/components/ui/dropdown-menu";
import { cn } from "@multica/ui/lib/utils";
import { useT } from "../../i18n";

export function IssueReminderFilterChip() {
  const wsId = useWorkspaceId();
  const remindersMap = useIssueRemindersMap(wsId);
  const reminderFilter = useViewStore((s) => s.reminderFilter);
  const setReminderFilter = useViewStore((s) => s.setReminderFilter);
  const { t } = useT("issues");

  const counts = useMemo(() => {
    const now = new Date();
    let total = 0;
    let today = 0;
    let due = 0;
    for (const r of remindersMap.values()) {
      total += 1;
      if (isIssueReminderDue(r, now)) due += 1;
      if (isIssueReminderToday(r, now)) today += 1;
    }
    return { total, today, due };
  }, [remindersMap]);

  if (counts.total === 0 && !reminderFilter) return null;

  const activeLabel =
    reminderFilter === "due"
      ? t(($) => $.reminder.filter_due)
      : reminderFilter === "today"
        ? t(($) => $.reminder.filter_today)
        : reminderFilter === "has_reminder"
          ? t(($) => $.reminder.filter_all)
          : counts.due > 0
            ? t(($) => $.reminder.due_count, { count: counts.due })
            : t(($) => $.reminder.filter_trigger, { count: counts.total });

  return (
    <div className="inline-flex items-center gap-0.5">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant={reminderFilter ? "brandSubtle" : "ghost"}
              size="sm"
              data-testid="issue-reminder-filter-chip"
              className={cn(
                "h-7 gap-1.5 rounded-md px-2 text-caption font-medium tabular-nums",
                !reminderFilter &&
                  counts.due > 0 &&
                  "bg-warning/15 text-warning-foreground hover:bg-warning/25",
              )}
            >
              {counts.due > 0 || reminderFilter === "due" ? (
                <BellRing className="size-3.5 shrink-0" />
              ) : (
                <Clock className="size-3.5 shrink-0" />
              )}
              <span>{activeLabel}</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-44">
          {(
            [
              { key: "has_reminder", label: t(($) => $.reminder.filter_all), count: counts.total },
              { key: "due", label: t(($) => $.reminder.filter_due), count: counts.due },
              { key: "today", label: t(($) => $.reminder.filter_today), count: counts.today },
            ] as { key: IssueReminderFilter; label: string; count: number }[]
          ).map((option) => (
            <DropdownMenuItem
              key={option.key}
              onClick={() =>
                setReminderFilter(reminderFilter === option.key ? null : option.key)
              }
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-2">
                <Check
                  className={cn(
                    "size-3.5",
                    reminderFilter === option.key ? "opacity-100" : "opacity-0",
                  )}
                />
                {option.label}
              </span>
              <span className="text-caption tabular-nums text-muted-foreground">
                {option.count}
              </span>
            </DropdownMenuItem>
          ))}
          {reminderFilter && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setReminderFilter(null)}>
                <X className="size-3.5" />
                {t(($) => $.reminder.filter_clear)}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
