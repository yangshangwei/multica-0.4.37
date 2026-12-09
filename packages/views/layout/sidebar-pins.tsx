"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, closestCenter } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, sortableKeyboardCoordinates, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { PinnedItem } from "@multica/core/types";
import { cn } from "@multica/ui/lib/utils";
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from "@multica/ui/components/ui/sidebar";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@multica/ui/components/ui/dropdown-menu";
import { ArrowDown, ArrowUp, BookmarkX, GripVertical, MoreHorizontal } from "lucide-react";
import { AppLink } from "../navigation";
import { useT } from "../i18n";

export interface PinMoveActions {
  onMove: (offset: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}

/** Freeze geometry only for the gesture; Query owns the order at every other time. */
export function SidebarPinList({ pins, onReorder, children }: {
  pins: PinnedItem[];
  onReorder: (pins: PinnedItem[]) => void;
  children: (pin: PinnedItem, actions: PinMoveActions) => ReactNode;
}) {
  const { t } = useT("layout");
  const [dragSnapshot, setDragSnapshot] = useState<{ pins: PinnedItem[]; event: Event } | null>(null);
  const visiblePins = dragSnapshot?.pins ?? pins;
  useEffect(() => {
    if (!(dragSnapshot?.event instanceof PointerEvent)) return;
    const pointer = dragSnapshot.event;
    const target = pointer.target;
    if (!(target instanceof Node)) return;
    const owner = target.ownerDocument;
    const window = owner?.defaultView;
    if (!owner || !window) return;
    // PointerSensor already owns cancellation and listener cleanup. A window
    // blur does not emit pointercancel, so forward that missing terminal event.
    const cancel = () => owner.dispatchEvent(new PointerEvent("pointercancel", {
      pointerId: pointer.pointerId, pointerType: pointer.pointerType, isPrimary: pointer.isPrimary,
    }));
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, [dragSnapshot]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const reorder = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= pins.length || from === to) return;
    onReorder(arrayMove(pins, from, to));
  };
  return <DndContext sensors={sensors} collisionDetection={closestCenter}
    accessibility={{ screenReaderInstructions: { draggable: t(($) => $.sidebar.pin_drag_instructions) },
      announcements: {
        onDragStart: () => t(($) => $.sidebar.pin_drag_started),
        onDragOver: ({ over }) => over ? t(($) => $.sidebar.pin_drag_position, { position: visiblePins.findIndex((pin) => pin.id === over.id) + 1 }) : undefined,
        onDragEnd: () => t(($) => $.sidebar.pin_drag_finished),
        onDragCancel: () => t(($) => $.sidebar.pin_drag_cancelled),
      } }}
    onDragStart={({ activatorEvent }) => setDragSnapshot({ pins, event: activatorEvent })}
    onDragCancel={() => setDragSnapshot(null)}
    onDragEnd={({ active, over }) => {
      setDragSnapshot(null);
      if (!over) return;
      // Reconcile against the newest cache, including additions/removals during drag.
      reorder(pins.findIndex((pin) => pin.id === active.id), pins.findIndex((pin) => pin.id === over.id));
    }}>
    <SortableContext items={visiblePins.map((pin) => pin.id)} strategy={verticalListSortingStrategy}>
      <SidebarMenu className="gap-0.5">
        {visiblePins.map((pin) => {
          const index = pins.findIndex((item) => item.id === pin.id);
          return children(pin, { canMoveUp: index > 0, canMoveDown: index >= 0 && index < pins.length - 1,
            onMove: (offset) => reorder(index, index + offset) });
        })}
      </SidebarMenu>
    </SortableContext>
  </DndContext>;
}

const pinControlClass = "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring max-lg:size-11 [@media(any-pointer:coarse)]:size-11";

export function SortablePinItem({ pin, href, pathname, onUnpin, label, iconNode, onNavigate, isActiveOverride,
  onMove, canMoveUp, canMoveDown, linkRef }: {
  pin: PinnedItem;
  href: string;
  pathname: string;
  onUnpin: () => void;
  label: string;
  iconNode: ReactNode;
  onNavigate?: () => void;
  isActiveOverride?: boolean;
  linkRef?: Ref<HTMLAnchorElement>;
} & PinMoveActions) {
  const { t } = useT("layout");
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: pin.id });
  const [menuOpen, setMenuOpen] = useState(false);
  const row = useRef<HTMLLIElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const isActive = isActiveOverride ?? pathname === href;
  return <SidebarMenuItem ref={(element) => { row.current = element; setNodeRef(element); }} data-pin-id={pin.id}
    style={{ transform: CSS.Transform.toString(transform), transition }}
    className={cn("group/pin relative flex min-w-0 items-center", isDragging && "opacity-30")}>
    <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
      aria-label={t(($) => $.sidebar.pin_reorder, { name: label })}
      aria-roledescription={t(($) => $.sidebar.pin_drag_role)}
      className={cn(
        pinControlClass,
        "touch-none cursor-grab active:cursor-grabbing",
        "lg:absolute lg:-left-1.5 lg:top-1/2 lg:z-10 lg:h-6 lg:w-3.5 lg:-translate-y-1/2 lg:opacity-0 lg:transition-opacity lg:hover:bg-transparent",
        "lg:group-hover/pin:opacity-100 lg:group-focus-within/pin:opacity-100",
        "[@media(any-pointer:coarse)]:static [@media(any-pointer:coarse)]:translate-y-0 [@media(any-pointer:coarse)]:opacity-100",
        (menuOpen || isDragging) && "lg:opacity-100",
      )}>
      <GripVertical aria-hidden className="size-3.5" />
    </button>
    <SidebarMenuButton isActive={isActive} aria-current={isActive ? "page" : undefined}
      title={label} render={<AppLink ref={linkRef} href={href} newTabTitle={label} draggable={false} />} onClick={onNavigate}
      className={cn(
        "min-w-0 flex-1 text-muted-foreground hover:not-data-active:bg-sidebar-accent/70 data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground",
        "lg:group-hover/pin:pr-8 lg:group-focus-within/pin:pr-8",
        "[@media(any-pointer:coarse)]:pr-2",
        menuOpen && "lg:pr-8",
      )}>
      {iconNode}<span className="min-w-0 flex-1 truncate">{label}</span>
    </SidebarMenuButton>
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger aria-label={t(($) => $.sidebar.pin_actions, { name: label })}
        className={cn(
          pinControlClass,
          "lg:absolute lg:right-1 lg:top-1/2 lg:z-10 lg:size-6 lg:-translate-y-1/2 lg:opacity-0 lg:transition-opacity",
          "lg:group-hover/pin:opacity-100 lg:group-focus-within/pin:opacity-100",
          "[@media(any-pointer:coarse)]:static [@media(any-pointer:coarse)]:translate-y-0 [@media(any-pointer:coarse)]:opacity-100",
          menuOpen && "lg:bg-sidebar-accent lg:text-sidebar-accent-foreground lg:opacity-100",
        )}>
        <MoreHorizontal aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="start" className="max-w-[calc(100vw-2rem)]" finalFocus={() => returnFocus.current ?? true}>
        <DropdownMenuItem disabled={!canMoveUp} className="max-lg:min-h-11 [@media(any-pointer:coarse)]:min-h-11" onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden />{t(($) => $.sidebar.pin_move_up)}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canMoveDown} className="max-lg:min-h-11 [@media(any-pointer:coarse)]:min-h-11" onClick={() => onMove(1)}>
          <ArrowDown aria-hidden />{t(($) => $.sidebar.pin_move_down)}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="max-lg:min-h-11 [@media(any-pointer:coarse)]:min-h-11" onClick={() => {
          const current = row.current;
          returnFocus.current = current?.nextElementSibling?.querySelector<HTMLAnchorElement>("a[href]")
            ?? current?.previousElementSibling?.querySelector<HTMLAnchorElement>("a[href]")
            ?? current?.closest("nav")?.querySelector<HTMLElement>('[data-sidebar="menu-button"]') ?? null;
          onUnpin();
        }}>
          <BookmarkX aria-hidden />{t(($) => $.sidebar.unpin_tooltip)}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </SidebarMenuItem>;
}
