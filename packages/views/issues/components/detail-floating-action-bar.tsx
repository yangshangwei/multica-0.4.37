"use client";

import { useRef, type ReactNode } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  BellRing,
  Bookmark,
  Check,
  CircleCheck,
  CircleDot,
  Clock,
  Copy,
  MoreHorizontal,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
  UserCircle2,
} from "lucide-react";
import type { Issue, IssueReminder, UpdateIssueRequest } from "@multica/core/types";
import { issueBehavesAsAny } from "@multica/core/issues";
import { isIssueReminderDue } from "@multica/core/issues/reminders";
import { useIssueStatuses } from "@multica/core/issue-statuses/hooks";
import { useWorkspaceId } from "@multica/core/hooks";
import { useActorName } from "@multica/core/workspace/hooks";
import { Button } from "@multica/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@multica/ui/components/ui/dropdown-menu";
import { cn } from "@multica/ui/lib/utils";
import { ActorAvatar } from "../../common/actor-avatar";
import { useT } from "../../i18n";
import { formatInboxReminderTime } from "../../inbox/components/inbox-reminder-time";
import { StatusIcon } from "./status-icon";
import { StatusPicker } from "./pickers/status-picker";
import { ManualCreateAssigneePicker } from "../../modals/manual-create-assignee-picker";
import { useStatusLabel } from "../utils/status-label";

export interface InboxFloatingControls {
  isArchived: boolean;
  isSnoozed: boolean;
  isRead: boolean;
  isPinned: boolean;
  snoozedUntil?: string | null;
  snoozeNote?: string | null;
  snoozeBusy?: boolean;
  pinBusy?: boolean;
  onSnooze: (anchor: HTMLElement) => void;
  onUnsnooze?: () => void;
  onArchiveToggle: () => void;
  onReadToggle: () => void;
  onPinToggle?: () => void;
  archiveShortcutLabel?: string;
}

export interface DetailFloatingActionBarProps {
  issue: Issue;
  executionAllowed: boolean;
  hidden?: boolean;
  showScrollToBottom?: boolean;
  onScrollToBottom?: () => void;
  onUpdateField: (updates: Partial<UpdateIssueRequest>, options?: { onSuccess?: () => void }) => void;
  /** Ordinary issue personal reminder state & trigger. */
  reminder?: IssueReminder | null;
  reminderBusy?: boolean;
  onOpenReminder?: (anchor: HTMLElement) => void;
  reminderButtonRef?: React.RefObject<HTMLButtonElement | null>;
  /** Ordinary issue secondary actions for the overflow menu. */
  isPinned?: boolean;
  onTogglePin?: () => void;
  onCopyLink?: () => void;
  onDelete?: () => void;
  /** When present, renders the unified inbox right-hand action slot. */
  inboxControls?: InboxFloatingControls;
  extraTrailing?: ReactNode;
}

function ShortcutKbd({
  children,
  inverted = false,
}: {
  children: ReactNode;
  inverted?: boolean;
}) {
  return (
    <kbd
      aria-hidden
      className={cn(
        "hidden sm:inline-flex h-5 min-w-5 items-center justify-center rounded px-1 font-sans text-micro font-medium tabular-nums",
        inverted
          ? "border border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground"
          : "border border-border bg-muted text-muted-foreground",
      )}
    >
      {children}
    </kbd>
  );
}

/**
 * Shared floating action pill anchored above the comment composer on both
 * ordinary Issue Detail and Inbox Detail views.
 */
export function DetailFloatingActionBar({
  issue,
  executionAllowed,
  hidden = false,
  showScrollToBottom = false,
  onScrollToBottom,
  onUpdateField,
  reminder,
  reminderBusy = false,
  onOpenReminder,
  reminderButtonRef,
  isPinned = false,
  onTogglePin,
  onCopyLink,
  onDelete,
  inboxControls,
  extraTrailing,
}: DetailFloatingActionBarProps) {
  const { t, i18n } = useT("issues");
  const { t: tInbox } = useT("inbox");
  const wsId = useWorkspaceId();
  const { categoryOf, colorOf } = useIssueStatuses(wsId);
  const labelOf = useStatusLabel(wsId);
  const { getActorName } = useActorName();
  const localReminderBtnRef = useRef<HTMLButtonElement>(null);
  const resolvedReminderRef = reminderButtonRef ?? localReminderBtnRef;

  const locale = i18n?.language ?? "en";
  const isTerminal = issueBehavesAsAny(issue, ["done", "cancelled"]);
  const reminderDue = reminder ? isIssueReminderDue(reminder) : false;
  const assigneeName =
    issue.assignee_type && issue.assignee_id
      ? getActorName(issue.assignee_type, issue.assignee_id)
      : null;

  return (
    <div
      data-slot="detail-floating-action-bar"
      inert={hidden || undefined}
      className={cn(
        "pointer-events-none flex w-full items-center justify-center gap-2 transition-[opacity,transform] duration-150 motion-reduce:transition-none",
        hidden ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100",
      )}
    >
      <div
        role="toolbar"
        aria-label={t(($) => $.floating_bar.aria_label)}
        className={cn(
          "flex max-w-full items-center gap-1 rounded-full bg-surface-raised px-2 py-1.5 shadow-[var(--menu-shadow)] ring-1 ring-surface-border",
          hidden ? "pointer-events-none" : "pointer-events-auto",
        )}
      >
        {/* Status & Assignee quick pickers */}
        {executionAllowed && (
          <>
            <StatusPicker
              status={issue.status}
              side="top"
              align="start"
              onUpdate={(updates) => onUpdateField(updates)}
              triggerRender={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-2.5 text-label font-medium text-foreground"
                >
                  <StatusIcon
                    status={issue.status}
                    category={categoryOf(issue.status)}
                    color={colorOf(issue.status)}
                    className="size-3.5 shrink-0"
                  />
                  <span className="max-w-28 truncate">{labelOf(issue.status)}</span>
                </Button>
              }
            />

            <ManualCreateAssigneePicker
              wsId={wsId}
              assigneeType={issue.assignee_type}
              assigneeId={issue.assignee_id}
              side="top"
              align="start"
              onUpdate={(updates) => onUpdateField(updates)}
              triggerRender={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-2.5 text-label font-medium text-foreground"
                />
              }
              trigger={
                issue.assignee_type && issue.assignee_id ? (
                  <>
                    <ActorAvatar
                      actorType={issue.assignee_type}
                      actorId={issue.assignee_id}
                      size="sm"
                    />
                    <span className="hidden max-w-28 truncate sm:inline">{assigneeName}</span>
                  </>
                ) : (
                  <>
                    <UserCircle2 className="size-4 shrink-0 text-muted-foreground" />
                    <span className="hidden text-muted-foreground sm:inline">
                      {t(($) => $.table.unassigned)}
                    </span>
                  </>
                )
              }
            />

            <div aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          </>
        )}

        {/* Right-hand action slot: Inbox mode vs Ordinary Issue mode */}
        {inboxControls ? (
          <>
            {!inboxControls.isArchived && (
              <Button
                ref={resolvedReminderRef}
                type="button"
                variant="ghost"
                size="sm"
                disabled={inboxControls.snoozeBusy}
                aria-haspopup="dialog"
                onClick={(event) => inboxControls.onSnooze(event.currentTarget)}
                className={cn(
                  "h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-2.5 text-label font-medium",
                  inboxControls.isSnoozed
                    ? "bg-warning/15 text-warning-foreground hover:bg-warning/25"
                    : "text-foreground",
                )}
              >
                <Clock className="size-3.5 shrink-0" />
                <span>
                  {inboxControls.isSnoozed
                    ? tInbox(($) => $.snooze.change_time)
                    : tInbox(($) => $.snooze.action)}
                </span>
                <ShortcutKbd>H</ShortcutKbd>
              </Button>
            )}

            {inboxControls.isSnoozed && inboxControls.onUnsnooze && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={inboxControls.snoozeBusy}
                onClick={inboxControls.onUnsnooze}
                className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-2.5 text-label font-medium text-foreground"
              >
                <BellRing className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">{tInbox(($) => $.snooze.remind_now)}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={inboxControls.onArchiveToggle}
              className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-3 text-label font-medium"
            >
              {inboxControls.isArchived ? (
                <ArchiveRestore className="size-3.5 shrink-0" />
              ) : (
                <Archive className="size-3.5 shrink-0" />
              )}
              <span>
                {inboxControls.isArchived
                  ? tInbox(($) => $.context_menu.unarchive)
                  : tInbox(($) => $.context_menu.archive)}
              </span>
              <ShortcutKbd inverted>{inboxControls.archiveShortcutLabel ?? "E"}</ShortcutKbd>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t(($) => $.detail.actions_tooltip)}
                    className="size-8 [@media(pointer:coarse)]:size-11 rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent side="top" align="end" sideOffset={8} className="min-w-44">
                {!inboxControls.isArchived && (
                  <DropdownMenuItem
                    onClick={inboxControls.onReadToggle}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="flex items-center gap-2">
                      {inboxControls.isRead ? (
                        <CircleDot className="size-4" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      {inboxControls.isRead
                        ? tInbox(($) => $.context_menu.mark_unread)
                        : tInbox(($) => $.context_menu.mark_read)}
                    </span>
                    <ShortcutKbd>U</ShortcutKbd>
                  </DropdownMenuItem>
                )}
                {inboxControls.onPinToggle && (
                  <DropdownMenuItem
                    disabled={inboxControls.pinBusy}
                    onClick={inboxControls.onPinToggle}
                  >
                    {inboxControls.isPinned ? (
                      <PinOff className="size-4" />
                    ) : (
                      <Pin className="size-4 -rotate-45" />
                    )}
                    {inboxControls.isPinned
                      ? tInbox(($) => $.pin.unpin)
                      : tInbox(($) => $.pin.pin)}
                  </DropdownMenuItem>
                )}
                {onCopyLink && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onCopyLink}>
                      <Copy className="size-4" />
                      {t(($) => $.actions.copy_link)}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <>
            {onOpenReminder && (
              <Button
                ref={resolvedReminderRef}
                type="button"
                variant="ghost"
                size="sm"
                disabled={reminderBusy}
                aria-haspopup="dialog"
                title={reminder?.note || undefined}
                data-testid="issue-floating-reminder-button"
                onClick={(event) => onOpenReminder(event.currentTarget)}
                className={cn(
                  "h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-2.5 text-label font-medium",
                  reminder
                    ? reminderDue
                      ? "bg-warning/20 text-warning-foreground hover:bg-warning/30"
                      : "bg-warning/15 text-warning-foreground hover:bg-warning/25"
                    : "text-foreground",
                )}
              >
                {reminderDue ? (
                  <BellRing className="size-3.5 shrink-0" />
                ) : (
                  <Clock className="size-3.5 shrink-0" />
                )}
                <span className="tabular-nums">
                  {reminder
                    ? reminderDue
                      ? t(($) => $.reminder.due_label)
                      : formatInboxReminderTime(reminder.remind_at, locale)
                    : t(($) => $.reminder.action)}
                </span>
                {!reminder && <ShortcutKbd>H</ShortcutKbd>}
              </Button>
            )}

            {executionAllowed && !isTerminal && (
              <Button
                type="button"
                variant="default"
                size="sm"
                data-testid="issue-floating-mark-done-button"
                onClick={() => onUpdateField({ status: "done" })}
                className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-3 text-label font-medium"
              >
                <CircleCheck className="size-3.5 shrink-0" />
                <span>{t(($) => $.floating_bar.mark_done)}</span>
              </Button>
            )}

            {executionAllowed && isTerminal && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="issue-floating-reopen-button"
                onClick={() => onUpdateField({ status: "todo" })}
                className="h-8 [@media(pointer:coarse)]:min-h-11 gap-1.5 rounded-full px-3 text-label font-medium"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span>{t(($) => $.floating_bar.reopen)}</span>
              </Button>
            )}

            {(onTogglePin || onCopyLink || onDelete) && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t(($) => $.detail.actions_tooltip)}
                      className="size-8 [@media(pointer:coarse)]:size-11 rounded-full text-muted-foreground hover:text-foreground"
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent side="top" align="end" sideOffset={8} className="min-w-44">
                  {onTogglePin && (
                    <DropdownMenuItem onClick={onTogglePin}>
                      <Bookmark className={cn("size-4", isPinned && "fill-current")} />
                      {isPinned ? t(($) => $.detail.unpin_tooltip) : t(($) => $.detail.pin_tooltip)}
                    </DropdownMenuItem>
                  )}
                  {onCopyLink && (
                    <DropdownMenuItem onClick={onCopyLink}>
                      <Copy className="size-4" />
                      {t(($) => $.actions.copy_link)}
                    </DropdownMenuItem>
                  )}
                  {onDelete && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={onDelete}>
                        <Trash2 className="size-4" />
                        {t(($) => $.actions.delete_issue)}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        )}

        {extraTrailing}
      </div>

      {showScrollToBottom && onScrollToBottom && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t(($) => $.floating_bar.scroll_to_bottom)}
          onClick={onScrollToBottom}
          className={cn(
            "size-9 [@media(pointer:coarse)]:size-11 shrink-0 rounded-full bg-surface-raised text-foreground shadow-[var(--menu-shadow)] ring-1 ring-surface-border hover:bg-surface-hover",
            hidden ? "pointer-events-none" : "pointer-events-auto",
          )}
        >
          <ArrowDown className="size-4" />
        </Button>
      )}
    </div>
  );
}
