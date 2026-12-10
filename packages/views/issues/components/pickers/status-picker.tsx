"use client";

import { useId, useMemo, useState } from "react";
import type { IssueStatus, UpdateIssueRequest } from "@multica/core/types";
import { STATUS_CONFIG } from "@multica/core/issues/config";
import { useIssueStatuses } from "@multica/core/issue-statuses/hooks";
import { useWorkspaceId } from "@multica/core/hooks";
import { StatusIcon } from "../status-icon";
import { PropertyPicker, PickerItem } from "./property-picker";
import { useT } from "../../../i18n";
import { useStatusLabel } from "../../utils/status-label";
import { useStatusOptions, type StatusOption } from "../../utils/status-options";

/** Above this many options the flat list stops being scannable. */
const SEARCH_THRESHOLD = 9;

export function StatusPicker({
  status,
  onUpdate,
  trigger: customTrigger,
  triggerRender,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  align,
  side,
  getOptionDescription,
}: {
  /**
   * The currently-selected status, used to check the matching row. `null`
   * means "no single current value" (e.g. a batch selection spanning several
   * statuses) — no row is checked. Single-issue callers always pass a concrete
   * status.
   */
  status: IssueStatus | null;
  onUpdate: (updates: Partial<UpdateIssueRequest>) => void;
  trigger?: React.ReactNode;
  triggerRender?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  /** Explain a status in forms without changing the default compact picker. */
  getOptionDescription?: (option: StatusOption) => string | undefined;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;
  const [query, setQuery] = useState("");
  const { t } = useT("issues");
  const listboxId = useId();
  // Callers provide the workspace slug through the shell or a scoped form.
  const wsId = useWorkspaceId();
  const { categoryOf, colorOf } = useIssueStatuses(wsId);
  const labelOf = useStatusLabel(wsId);

  /**
   * Offerable statuses as one flat list, in canonical category order.
   *
   * Archived statuses are excluded: archiving retires a status from future
   * assignment while leaving the issues already on it untouched. Falls back to
   * the 7 built-ins until the catalog lands, so a cold render offers exactly
   * what it always did instead of an empty popover. (MUL-6243)
   */
  const allOptions = useStatusOptions(wsId);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [allOptions, query]);

  const searchable = allOptions.length > SEARCH_THRESHOLD;

  return (
    <PropertyPicker
      open={open}
      onOpenChange={(v) => {
        if (!v) setQuery("");
        setOpen(v);
      }}
      width={getOptionDescription ? "w-80 max-w-[calc(100vw-2rem)]" : "w-52"}
      align={align}
      side={side}
      triggerRender={triggerRender}
      searchable={searchable}
      searchPlaceholder={t(($) => $.filters.search_status)}
      onSearchChange={setQuery}
      listboxId={listboxId}
      listboxLabel={t(($) => $.actions.status)}
      trigger={
        customTrigger ??
        (status != null ? (
          <>
            <StatusIcon
              status={status}
              category={categoryOf(status)}
              color={colorOf(status)}
              className="h-3.5 w-3.5 shrink-0"
            />
            <span className="truncate">{labelOf(status)}</span>
          </>
        ) : null)
      }
    >
      {options.map((option) => {
        const description = getOptionDescription?.(option);
        return (
        <PickerItem
          key={option.key}
          optionId={`${listboxId}-${option.key}`}
          selected={option.key === status}
          className={getOptionDescription ? "min-h-11" : undefined}
          hoverClassName={STATUS_CONFIG[option.category].hoverBg}
          onClick={() => {
            onUpdate({ status: option.key });
            setOpen(false);
            setQuery("");
          }}
        >
          <StatusIcon
            status={option.key}
            category={option.category}
            color={option.color}
            className="h-3.5 w-3.5 shrink-0"
          />
          {description ? <span className="min-w-0 flex-1">
            <span className={`block truncate ${option.key === status ? "font-medium" : ""}`}>{option.label}</span>
            <span className="block whitespace-normal text-caption text-muted-foreground [overflow-wrap:anywhere]">{description}</span>
          </span> : <span className="truncate">{option.label}</span>}
        </PickerItem>
        );
      })}
    </PropertyPicker>
  );
}
