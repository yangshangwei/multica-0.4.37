"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ArrowLeft, CalendarClock, Clock, Trash2 } from "lucide-react";
import {
  inboxSnoozePresets,
  parseInboxSnoozeDateTime,
  toInboxLocalDateTime,
} from "@multica/core/inbox";
import { isImeComposing } from "@multica/core/utils";
import { Button } from "@multica/ui/components/ui/button";
import { Calendar } from "@multica/ui/components/ui/calendar";
import { Input } from "@multica/ui/components/ui/input";
import { Popover } from "@multica/ui/components/ui/popover";
import { usePopupVisibility } from "@multica/ui/components/ui/popup-visibility";
import { useT } from "../i18n";
import { formatInboxReminderTime } from "../inbox/components/inbox-reminder-time";

export interface ReminderTimePickerProps {
  open: boolean;
  anchor: HTMLElement | null;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  currentRemindAt?: string | null;
  currentNote?: string | null;
  busy?: boolean;
  onClose: () => void;
  onSave: (isoTime: string, note: string) => Promise<void>;
  onClear?: () => Promise<void>;
}

/**
 * Shared personal reminder time picker (presets + custom date/time).
 * Reuses the inbox snooze preset schedule and local timezone parsing so
 * ordinary tasks and inbox items share identical time semantics.
 */
export function ReminderTimePicker({
  open,
  anchor,
  side = "top",
  align = "center",
  currentRemindAt,
  currentNote,
  busy = false,
  onClose,
  onSave,
  onClear,
}: ReminderTimePickerProps) {
  const { t, i18n } = useT("issues");
  const { t: tInbox } = useT("inbox");
  const visible = usePopupVisibility();
  const popupId = useId();
  const anchorRef = useRef(anchor);
  const firstPresetRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timesRef = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const [openedAt, setOpenedAt] = useState(() => new Date());
  const [custom, setCustom] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [originalTime, setOriginalTime] = useState<{ value: string; date: Date } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = busy || saving;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const locale = i18n?.language ?? "en";
  const presets = useMemo(() => inboxSnoozePresets(openedAt), [openedAt]);

  useEffect(() => {
    if (anchor) anchorRef.current = anchor;
  }, [anchor]);

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const existing = currentRemindAt ? new Date(currentRemindAt) : null;
    const initial =
      existing && Number.isFinite(existing.getTime()) && existing.getTime() > now.getTime()
        ? existing
        : inboxSnoozePresets(now).find((preset) => preset.key === "tomorrow")?.date;
    setOpenedAt(now);
    const initialValue = initial ? toInboxLocalDateTime(initial) : "";
    setValue(initialValue);
    setNote(currentNote ?? "");
    setOriginalTime(initial ? { value: initialValue, date: initial } : null);
    setCustom(false);
    setError("");
  }, [open, currentRemindAt, currentNote]);

  useEffect(() => {
    if (custom && open) inputRef.current?.focus();
  }, [custom, open]);

  useEffect(() => {
    if (!visible && open) onClose();
  }, [visible, open, onClose]);

  const submit = async (date: Date | null) => {
    if (inFlight.current || pending) return;
    if (!date || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      setError(tInbox(($) => $.snooze.invalid_time));
      inputRef.current?.focus();
      return;
    }
    setError("");
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave(date.toISOString(), note.trim());
      onClose();
    } catch {
      setError(t(($) => $.reminder.save_failed));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!onClear || inFlight.current || pending) return;
    setError("");
    inFlight.current = true;
    setSaving(true);
    try {
      await onClear();
      onClose();
    } catch {
      setError(t(($) => $.reminder.clear_failed));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const selectedDate = value ? new Date(`${value.slice(0, 10)}T12:00:00`) : undefined;
  const resolveCustomDate = () =>
    originalTime && value === originalTime.value
      ? originalTime.date
      : parseInboxSnoozeDateTime(value, new Date());
  const validCustomDate = resolveCustomDate();
  const today = new Date(openedAt.getFullYear(), openedAt.getMonth(), openedAt.getDate());

  return (
    <Popover
      open={open}
      modal
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending && !inFlight.current) onClose();
      }}
    >
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          anchor={anchor}
          side={side}
          align={align}
          sideOffset={8}
          className="isolate z-50"
        >
          <PopoverPrimitive.Popup
            id={popupId}
            data-slot="popover-content"
            aria-busy={pending}
            hidden={!visible}
            inert={!visible}
            aria-hidden={!visible || undefined}
            initialFocus={firstPresetRef}
            finalFocus={() => {
              if (!visible) return false;
              const el = anchorRef.current;
              return el?.isConnected ? el : false;
            }}
            className="flex w-80 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-2rem)] flex-col gap-2 overflow-y-auto rounded-xl bg-surface-raised p-2.5 text-body text-popover-foreground shadow-[var(--menu-shadow)] ring-1 ring-surface-border outline-none"
            onKeyDown={(event) => {
              event.stopPropagation();
              if (isImeComposing(event)) return;
              if (event.key === "Escape") {
                event.preventDefault();
                if (!pending && !inFlight.current) onClose();
                return;
              }
              if (!timesRef.current?.contains(event.target as Node)) return;
              if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const buttons = Array.from(
                timesRef.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
              );
              const current = buttons.findIndex((button) => button === document.activeElement);
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? buttons.length - 1
                    : (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                      buttons.length;
              buttons[next]?.focus();
            }}
          >
            <div className="flex items-center justify-between gap-2 px-1 py-1">
              <div className="flex min-w-0 items-center gap-2">
                <Clock className="size-4 shrink-0 text-muted-foreground" />
                <PopoverPrimitive.Title className="min-w-0 truncate text-body font-semibold">
                  {currentRemindAt ? t(($) => $.reminder.change_title) : t(($) => $.reminder.title)}
                </PopoverPrimitive.Title>
              </div>
              {currentRemindAt && (
                <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                  {formatInboxReminderTime(currentRemindAt, locale)}
                </span>
              )}
            </div>

            <div className="px-1">
              <Input
                type="text"
                value={note}
                maxLength={200}
                disabled={pending}
                placeholder={t(($) => $.reminder.note_placeholder)}
                aria-label={t(($) => $.reminder.note_label)}
                onChange={(event) => setNote(event.target.value)}
                className="h-9 [@media(pointer:coarse)]:min-h-11 w-full text-body"
              />
            </div>

            {!custom ? (
              <div
                ref={timesRef}
                role="group"
                aria-label={t(($) => $.reminder.title)}
                className="space-y-0.5"
              >
                {presets.map((preset, index) => (
                  <button
                    ref={index === 0 ? firstPresetRef : undefined}
                    key={preset.key}
                    type="button"
                    disabled={pending}
                    data-reminder-preset={preset.key}
                    onClick={() => void submit(preset.date)}
                    className="flex min-h-10 [@media(pointer:coarse)]:min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-body outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <span className="shrink-0">{tInbox(($) => $.snooze.presets[preset.key])}</span>
                    <span className="text-right text-caption tabular-nums text-muted-foreground">
                      {formatInboxReminderTime(preset.date.toISOString(), locale)}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setCustom(true);
                    setError("");
                  }}
                  className="flex min-h-10 [@media(pointer:coarse)]:min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-body outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                >
                  <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
                  {tInbox(($) => $.snooze.custom)}
                </button>
              </div>
            ) : (
              <form
                className="space-y-3 px-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit(resolveCustomDate());
                }}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => setCustom(false)}
                  className="-ml-2 min-h-9 [@media(pointer:coarse)]:min-h-11 gap-1.5 text-muted-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  {tInbox(($) => $.snooze.back)}
                </Button>
                <Calendar
                  mode="single"
                  selected={
                    selectedDate && Number.isFinite(selectedDate.getTime())
                      ? selectedDate
                      : undefined
                  }
                  defaultMonth={selectedDate}
                  disabled={(date) => pending || date.getTime() < today.getTime()}
                  onSelect={(date) => {
                    if (date) {
                      setValue(
                        `${toInboxLocalDateTime(date).slice(0, 10)}T${value.slice(11, 16) || "09:00"}`,
                      );
                    }
                    setError("");
                  }}
                  formatters={{
                    formatCaption: (date) =>
                      new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
                        date,
                      ),
                    formatWeekdayName: (date) =>
                      new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date),
                  }}
                  labels={{
                    labelNext: () => tInbox(($) => $.snooze.next_month),
                    labelPrevious: () => tInbox(($) => $.snooze.previous_month),
                    labelDayButton: (date) =>
                      new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date),
                  }}
                  className="mx-auto [@media(hover:none)]:hidden"
                />
                <label className="block space-y-1.5 text-caption font-medium">
                  <span>{tInbox(($) => $.snooze.custom_time)}</span>
                  <Input
                    ref={inputRef}
                    type="datetime-local"
                    value={value}
                    disabled={pending}
                    aria-invalid={!!error}
                    aria-label={tInbox(($) => $.snooze.custom_time)}
                    onChange={(event) => {
                      setValue(event.target.value);
                      setError("");
                    }}
                    className="min-h-10 [@media(pointer:coarse)]:min-h-11 w-full text-body text-foreground [color-scheme:light] dark:[color-scheme:dark]"
                  />
                </label>
                <p className="text-caption text-muted-foreground">
                  {tInbox(($) => $.snooze.timezone, { zone })}
                </p>
                {validCustomDate && (
                  <p className="text-caption tabular-nums text-muted-foreground">
                    {formatInboxReminderTime(validCustomDate.toISOString(), locale, true)}
                  </p>
                )}
                <Button type="submit" disabled={pending} className="min-h-10 [@media(pointer:coarse)]:min-h-11 w-full">
                  {pending
                    ? tInbox(($) => $.snooze.saving)
                    : currentRemindAt
                      ? t(($) => $.reminder.save_change)
                      : t(($) => $.reminder.confirm)}
                </Button>
              </form>
            )}

            {error && (
              <p role="alert" className="px-1 text-caption text-destructive">
                {error}
              </p>
            )}

            <PopoverPrimitive.Description className="px-1 text-caption leading-relaxed text-muted-foreground">
              {t(($) => $.reminder.hint)}
            </PopoverPrimitive.Description>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {currentRemindAt && onClear ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => void handleClear()}
                  className="min-h-9 [@media(pointer:coarse)]:min-h-11 gap-1.5 text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  {t(($) => $.reminder.clear)}
                </Button>
              ) : (
                <span />
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={onClose}
                className="min-h-9 [@media(pointer:coarse)]:min-h-11 text-muted-foreground"
              >
                {tInbox(($) => $.snooze.cancel)}
              </Button>
            </div>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
