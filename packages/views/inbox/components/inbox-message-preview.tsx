"use client";

import { useRef, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@multica/ui/components/ui/tooltip";

function hasClippedText(row: Element) {
  return Array.from(row.querySelectorAll<HTMLElement>("[data-inbox-preview]")).some(
    (field) => field.scrollWidth > field.clientWidth || field.scrollHeight > field.clientHeight,
  );
}

export function InboxMessagePreview({ children, title, metadata, detail }: {
  children: ReactElement;
  title: ReactNode;
  metadata?: ReactNode;
  detail?: ReactNode;
}) {
  const actions = useRef<{ close(): void; unmount(): void } | null>(null);
  const pressed = useRef(false);

  return (
    <Tooltip
      actionsRef={actions}
      onOpenChange={(open, { trigger, event, reason, cancel }) => {
        if (!open) return;
        const clickedDuringHover = reason === "trigger-hover" && pressed.current;
        const onControl = event.target instanceof Element &&
          event.target.closest("button:not([data-inbox-preview]), [data-slot=hover-card-trigger]");
        if (clickedDuringHover || onControl || !trigger || !hasClippedText(trigger)) cancel();
      }}
    >
      <TooltipTrigger
        render={children}
        delay={350}
        closeDelay={120}
        onPointerOver={({ target }) => {
          pressed.current = false;
          if (target instanceof Element && target.closest("[data-slot=hover-card-trigger]")) actions.current?.close();
        }}
        onPointerDownCapture={() => {
          pressed.current = true;
          actions.current?.close();
        }}
        onFocusCapture={({ target }) => {
          if (!target.matches("[data-inbox-preview]")) actions.current?.close();
        }}
        onClickCapture={() => actions.current?.close()}
      />
      <TooltipContent
        role="tooltip"
        side="right"
        sideOffset={8}
        align="start"
        alignOffset={0}
        className="block max-h-[min(24rem,var(--available-height))] w-96 max-w-[calc(100vw-2rem)] space-y-1.5 overflow-y-auto overscroll-contain p-3 text-body whitespace-pre-wrap shadow-md [overflow-wrap:anywhere]"
      >
        <p className="font-medium">{title}</p>
        {metadata && <p className="text-caption text-muted-foreground">{metadata}</p>}
        {detail && <p>{detail}</p>}
      </TooltipContent>
    </Tooltip>
  );
}
