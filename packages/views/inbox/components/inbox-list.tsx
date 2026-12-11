"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { Archive, ChevronDown, ChevronRight, Clock, Inbox, Pin } from "lucide-react";
import { inboxGroupKey, isInboxItemPinned, sortPinnedInboxItems } from "@multica/core/inbox/queries";
import { isEditableShortcutTarget } from "@multica/core/shortcuts";
import { isImeComposing } from "@multica/core/utils";
import type { InboxItem } from "@multica/core/types";
import type { InboxView } from "./inbox-view";
import { InboxListItem } from "./inbox-list-item";
import { VirtuosoSeed, VIRTUOSO_SEED_COUNT } from "../../common/virtuoso-seed";
import { useRestoredScrollOffset, useRestoredScrollRef } from "../../platform";
import { useT } from "../../i18n";

// Sizing only (like the board's card estimate): the seed's trailing spacer
// and Virtuoso's defaultItemHeight share this value so the scroller's height
// is truthful from the first frame and a restored offset sticks. A row is
// two text lines (body + caption) plus py-2.5.
const INBOX_ROW_ESTIMATED_HEIGHT = 58;
type InboxListRow =
  | { kind: "heading"; key: "pinned" | "other"; count: number }
  | { kind: "message"; key: string; item: InboxItem; position: number };
type FocusTarget = { key: string; control: "selection" | "pin"; restore: boolean; sourcePosition?: number };

/**
 * Scrollable, virtualized inbox notification list.
 *
 * Owns the scroll container so both the mobile and desktop layouts render an
 * identical scroller. Rows are virtualized via react-virtuoso so only the
 * visible window (plus a small overscan) is mounted — the notification list
 * can grow long and every row otherwise carries an avatar + hover card, so
 * mounting all of them inflates the tab-switch commit (MUL-4474).
 *
 * Virtualization changes exactly one thing: whether an off-screen row is in
 * the DOM. Selection, hover, archive, and scroll semantics are unchanged —
 * the row component and the callbacks are the same as the non-virtualized
 * list. `customScrollParent` keeps Virtuoso reading/writing the existing
 * `overflow-y-auto` element (same pattern as the issue-detail timeline), so
 * scroll position behaves exactly as before.
 *
 * Known virtualization tradeoff: keyboard Tab only reaches currently-mounted
 * rows; a keyboard-only user must scroll to bring off-screen rows into the
 * tab order. Arrow-key navigation (below) covers off-screen rows, because it
 * walks the data rather than the DOM.
 */
export function InboxList({
  items,
  view,
  selectedKey,
  archivedCount,
  snoozedCount,
  onSelect,
  onAction,
  onOpenArchived,
  onOpenSnoozed,
  emptyLabel,
  emptyAction,
  pinsCollapsed: controlledPinsCollapsed,
  onPinsCollapsedChange,
  revealSelection = false,
}: {
  items: InboxItem[];
  view: InboxView;
  selectedKey: string;
  // Deduplicated archived-issue count when loaded; undefined keeps the entry
  // reachable on demand without eagerly fetching the full archive list.
  archivedCount?: number;
  snoozedCount?: number;
  onSelect: (item: InboxItem) => void;
  onAction: (id: string) => void;
  onOpenArchived: () => void;
  onOpenSnoozed?: () => void;
  emptyLabel?: string;
  emptyAction?: ReactNode;
  pinsCollapsed?: boolean;
  onPinsCollapsedChange?: (collapsed: boolean) => void;
  /** Account entry/deep links reveal a target once, without following data changes. */
  revealSelection?: boolean;
}) {
  const { t } = useT("inbox");
  // Virtuoso's `customScrollParent` wants the actual HTMLElement, not a ref.
  // A callback ref into state hands the element over once it mounts and
  // triggers the re-render that lets Virtuoso attach to it.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const selectionButtons = useRef(new Map<string, HTMLButtonElement>());
  const pinButtons = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<FocusTarget | null>(null);
  const [, scheduleFocusRestore] = useState(0);
  const pinnedHeading = useRef<HTMLButtonElement | null>(null);
  const [localPinsCollapsed, setLocalPinsCollapsed] = useState(false);
  const pinsCollapsed = controlledPinsCollapsed ?? localPinsCollapsed;
  const setPinsCollapsed = onPinsCollapsedChange ?? setLocalPinsCollapsed;
  // Pull-based scroll restoration (MUL-4741): assign the saved offset at
  // ref-attach (the seed's estimate spacer gives the container a truthful
  // height on the first commit, so the assignment sticks pre-paint) and feed
  // the same offset into the Virtuoso as its initial position.
  const restoredScrollTop = useRestoredScrollOffset("list");
  const restoreScrollRef = useRestoredScrollRef("list");
  const attachScrollEl = useCallback(
    (el: HTMLDivElement | null) => {
      scrollRootRef.current = el;
      setScrollEl(el);
      restoreScrollRef(el);
    },
    [restoreScrollRef],
  );
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const isArchivedView = view === "archived";
  const isSnoozedView = view === "snoozed";
  const isInboxView = view === "inbox";
  const orderedItems = useMemo(() => isInboxView ? sortPinnedInboxItems(items) : items, [items, isInboxView]);
  const pinnedCount = isInboxView ? orderedItems.filter(isInboxItemPinned).length : 0;
  const visibleItems = useMemo(() => isInboxView && pinsCollapsed
    ? orderedItems.filter((item) => !isInboxItemPinned(item)) : orderedItems,
  [orderedItems, isInboxView, pinsCollapsed]);
  const rows = useMemo(() => {
    const result: InboxListRow[] = [];
    if (pinnedCount > 0) result.push({ kind: "heading", key: "pinned", count: pinnedCount });
    let ordinaryHeading = false;
    visibleItems.forEach((item, index) => {
      if (pinnedCount > 0 && !isInboxItemPinned(item) && !ordinaryHeading) {
        result.push({ kind: "heading", key: "other", count: items.length - pinnedCount });
        ordinaryHeading = true;
      }
      result.push({ kind: "message", key: inboxGroupKey(item), item, position: index + 1 });
    });
    return result;
  }, [items.length, visibleItems, pinnedCount]);
  const virtualIndices = useMemo(() => new Map(rows.flatMap((row, index) =>
    row.kind === "message" ? [[row.key, index] as const] : [])), [rows]);
  const revealedSelection = useRef<string | null>((restoredScrollTop ?? 0) > 0 ? selectedKey : null);
  useLayoutEffect(() => {
    if (!revealSelection || !scrollEl || revealedSelection.current === selectedKey) return;
    if (!selectedKey) { revealedSelection.current = ""; return; }
    const target = orderedItems.find((item) => (item.issue_id ?? item.id) === selectedKey);
    if (!target) return;
    if (pinsCollapsed && isInboxView && isInboxItemPinned(target)) {
      setPinsCollapsed(false);
      return;
    }
    const index = virtualIndices.get(inboxGroupKey(target));
    if (index === undefined || !virtuosoRef.current) return;
    virtuosoRef.current.scrollIntoView({ index });
    revealedSelection.current = selectedKey;
  }, [revealSelection, scrollEl, selectedKey, orderedItems, pinsCollapsed, isInboxView, setPinsCollapsed, virtualIndices]);
  const viewTitle = isArchivedView
    ? t(($) => $.list.archived_title)
    : isSnoozedView
      ? t(($) => $.list.snoozed_title)
      : t(($) => $.page.title);

  // Real row buttons own focus. Park it on the named list only while a virtual
  // destination is absent or the focused row scrolls out of the mounted range.
  // A later focus move cancels the handoff, including controls within the list.
  const focusControl = useCallback((key: string, control: FocusTarget["control"], button: HTMLButtonElement) => {
    // A remounted row is neither hovered nor focused, so its quick action is
    // display:none. Focus the title to reveal it before restoring the pin.
    // Focusing alone never selects or reads a notification.
    if (control === "pin") selectionButtons.current.get(key)?.focus({ preventScroll: true });
    button.focus({ preventScroll: true });
    if (document.activeElement === button) pendingFocus.current = null;
  }, []);
  const registerControl = useCallback((key: string, control: FocusTarget["control"], button: HTMLButtonElement | null) => {
    const root = scrollRootRef.current;
    const buttons = control === "pin" ? pinButtons.current : selectionButtons.current;
    if (!button) {
      const previous = buttons.get(key);
      if (root?.isConnected && previous === document.activeElement) {
        // Virtuoso may remove the old row in its own later commit, after this
        // parent's layout effect has already seen the new data. Capture the
        // departing row's rendered position and request another focus pass.
        pendingFocus.current ??= {
          key, control, restore: false,
          sourcePosition: Number(previous.closest('[role="listitem"]')?.getAttribute("aria-posinset")),
        };
        root.focus({ preventScroll: true });
        scheduleFocusRestore((attempt) => attempt + 1);
      }
      buttons.delete(key);
      return;
    }
    buttons.set(key, button);
    if (pendingFocus.current?.key === key && pendingFocus.current.control === control
      && document.activeElement === root && !button.disabled) {
      focusControl(key, control, button);
    }
  }, [focusControl]);
  const registerSelection = useCallback((key: string, button: HTMLButtonElement | null) => {
    registerControl(key, "selection", button);
  }, [registerControl]);
  const registerPin = useCallback((key: string, button: HTMLButtonElement | null) => {
    registerControl(key, "pin", button);
  }, [registerControl]);

  // Reordering can move the focused control outside Virtuoso's mounted range.
  // Keep that same control, without selecting/reading its notification. A later
  // user focus move cancels this handoff in the capture handlers below.
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target || document.activeElement !== scrollRootRef.current) return;
    const index = virtualIndices.get(target.key);
    if (index === undefined) {
      // A confirmed pin reaches Query before the page expands its collapsed
      // group. Keep the handoff through that intermediate render. A deliberate
      // focus move still cancels it, and removed groups fall through below.
      if (target.control === "pin" && pinsCollapsed
        && orderedItems.some((item) => inboxGroupKey(item) === target.key && isInboxItemPinned(item))) {
        target.restore = true;
        return;
      }
      if (pinsCollapsed && pinnedHeading.current) {
        pinnedHeading.current.focus({ preventScroll: true });
      }
      pendingFocus.current = null;
      return;
    }
    // Scrolling a focused row out of view should only park focus, not scroll
    // back against the user. Restore only arrow destinations or moved rows.
    const destination = rows[index];
    if (!target.restore && destination?.kind === "message" && target.sourcePosition === destination.position) {
      pendingFocus.current = null;
      return;
    }
    target.restore = true;
    const button = (target.control === "pin" ? pinButtons : selectionButtons).current.get(target.key);
    if (button && !button.disabled) {
      focusControl(target.key, target.control, button);
    } else if (!button) {
      virtuosoRef.current?.scrollIntoView({ index });
    }
  });

  // Arrow keys move the selection instead of scrolling the container — what
  // every mail-style list does (MUL-5622). Bound to the scroll container
  // rather than the document so it only fires while focus is inside the list:
  // pressing Down while reading the issue detail must not swap the row out
  // from under the reader.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    // A menu, editor, or text field that already acted on the arrow key owns
    // it; so does an IME candidate list mid-composition.
    if (event.defaultPrevented || isImeComposing(event)) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (isEditableShortcutTarget(event.target)) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    // Archive/menu buttons and avatar links own their keyboard interaction.
    if (target !== scrollEl && !target.hasAttribute("data-inbox-selection")) return;

    // Claim the key even at the ends of the list: falling through to the
    // native scroll there would move the viewport away from the selected row.
    event.preventDefault();
    const focusedId = target.dataset.inboxSelection;
    const current = visibleItems.findIndex((item) => focusedId
      ? item.id === focusedId
      : (item.issue_id ?? item.id) === selectedKey);
    const step = event.key === "ArrowDown" ? 1 : -1;
    // Nothing selected yet: Down enters the list at the top, Up at the bottom.
    const nextIndex =
      current < 0
        ? step === 1
          ? 0
          : visibleItems.length - 1
        : Math.min(Math.max(current + step, 0), visibleItems.length - 1);
    if (nextIndex === current) return;
    const nextItem = visibleItems[nextIndex];
    if (!nextItem) return;

    const nextKey = inboxGroupKey(nextItem);
    const nextButton = selectionButtons.current.get(nextKey);
    pendingFocus.current = nextButton ? null : { key: nextKey, control: "selection", restore: true };
    (nextButton ?? scrollEl)?.focus({ preventScroll: true });

    // Virtuoso's own scrollIntoView, never the DOM element's: the target row
    // may not be mounted, and the native call scrolls ancestors too. It is a
    // no-op while the row is already fully visible, so a selection moving
    // inside the viewport does not scroll the list.
    virtuosoRef.current?.scrollIntoView({ index: virtualIndices.get(nextKey) ?? nextIndex });
    onSelect(nextItem);
  };

  // These destinations stay outside the notification scroller so their
  // position and focus do not depend on the virtualized rows.
  const archivedEntry = isInboxView && (archivedCount === undefined || archivedCount > 0) ? (
    <button
      type="button"
      onClick={onOpenArchived}
      aria-label={`${t(($) => $.list.archived_title)}${archivedCount === undefined ? "" : ` ${archivedCount}`}`}
      className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left text-caption text-muted-foreground outline-none transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring [@media(pointer:coarse)]:h-11"
    >
      <span className="flex size-7 shrink-0 items-center justify-center">
        <Archive className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {t(($) => $.list.archived_title)}
      </span>
      {archivedCount !== undefined && (
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {" "}{archivedCount}
        </span>
      )}
      <ChevronRight className="size-4 shrink-0 text-faint-foreground" />
    </button>
  ) : null;

  const snoozedEntry = isInboxView && onOpenSnoozed ? (
    <button
      type="button"
      data-inbox-snoozed-entry=""
      onClick={onOpenSnoozed}
      aria-label={`${t(($) => $.list.snoozed_title)}${snoozedCount === undefined ? "" : ` ${snoozedCount}`}`}
      className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left text-caption text-muted-foreground outline-none transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring [@media(pointer:coarse)]:h-11"
    >
      <span className="flex size-7 shrink-0 items-center justify-center">
        <Clock className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {t(($) => $.list.snoozed_title)}
      </span>
      {snoozedCount !== undefined && (
        <span className="shrink-0 tabular-nums text-muted-foreground">{" "}{snoozedCount}</span>
      )}
      <ChevronRight className="size-4 shrink-0 text-faint-foreground" />
    </button>
  ) : null;
  const EmptyIcon = isSnoozedView ? Clock : Inbox;

  const emptyContent = (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <EmptyIcon className="mb-3 h-8 w-8 text-faint-foreground" />
        <p className="text-body">
          {emptyLabel ??
            (isArchivedView
              ? t(($) => $.list.archived_empty)
              : isSnoozedView ? t(($) => $.list.snoozed_empty) : t(($) => $.list.empty))}
        </p>
        {emptyAction && <div className="mt-3">{emptyAction}</div>}
      </div>
    </div>
  );

  const computeItemKey = (_index: number, row: InboxListRow) => row.key;
  const itemContent = (_index: number, row: InboxListRow) => row.kind === "heading" ? (
    row.key === "pinned" ? (
      <button
        ref={pinnedHeading}
        type="button"
        data-inbox-group="pinned"
        aria-expanded={!pinsCollapsed}
        aria-label={`${t(($) => $.pin.pinned)} ${row.count}`}
        onClick={() => setPinsCollapsed(!pinsCollapsed)}
        className="flex h-8 w-full items-center gap-1.5 rounded px-2 text-left text-caption text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
      >
        <Pin className="size-3" />
        <span>{t(($) => $.pin.pinned)}</span>
        <span className="tabular-nums">{row.count}</span>
        {pinsCollapsed ? <ChevronRight className="ml-auto size-3.5" /> : <ChevronDown className="ml-auto size-3.5" />}
      </button>
    ) : (
      <div className="flex h-8 items-center gap-1.5 px-2 text-caption text-muted-foreground">
        <span>{t(($) => $.pin.other)}</span><span className="tabular-nums">{row.count}</span>
      </div>
    )
  ) : (
    <InboxListItem
      item={row.item}
      view={view}
      isSelected={(row.item.issue_id ?? row.item.id) === selectedKey}
      position={row.position}
      totalCount={visibleItems.length}
      onSelectionMount={registerSelection}
      onPinMount={registerPin}
      onClick={() => onSelect(row.item)}
      onAction={() => onAction(row.item.id)}
    />
  );

  // While the callback ref hasn't handed the scroll element over yet (the first
  // render after a remount), seed a bounded slice of real rows so the list
  // never paints blank; once it's set, mount the Virtuoso with a matching
  // `initialItemCount` so the measurement frame keeps those rows (MUL-4750).
  const listContent = (
    <div
      ref={attachScrollEl}
      data-tab-scroll-root="list"
      role="list"
      aria-label={viewTitle}
      // Programmatically focusable only: the rows already carry their own tab
      // stops, so a tabbable container would just add a redundant one.
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onFocusCapture={(event) => {
        if (event.target !== event.currentTarget) pendingFocus.current = null;
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) pendingFocus.current = null;
      }}
      className="flex-1 min-h-0 overflow-y-auto outline-none"
    >
      <div className="px-2 py-1">
        {scrollEl ? (
          <Virtuoso
            ref={virtuosoRef}
            customScrollParent={scrollEl}
            data={rows}
            computeItemKey={computeItemKey}
            initialScrollTop={restoredScrollTop}
            initialItemCount={Math.min(rows.length, VIRTUOSO_SEED_COUNT)}
            defaultItemHeight={INBOX_ROW_ESTIMATED_HEIGHT}
            increaseViewportBy={{ top: 400, bottom: 400 }}
            itemContent={itemContent}
          />
        ) : (
          <VirtuosoSeed
            data={rows}
            itemContent={itemContent}
            computeItemKey={computeItemKey}
            estimatedItemHeight={INBOX_ROW_ESTIMATED_HEIGHT}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {items.length === 0 ? emptyContent : listContent}
      {(snoozedEntry || archivedEntry) && (
        <div className="flex shrink-0 flex-col gap-1 border-t bg-background px-2 py-2">
          {snoozedEntry}
          {archivedEntry}
        </div>
      )}
    </div>
  );
}
