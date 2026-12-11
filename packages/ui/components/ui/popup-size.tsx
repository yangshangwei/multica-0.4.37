"use client"

import * as React from "react"
import { Maximize2, Minimize2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@multica/ui/components/ui/button"
import { cn } from "@multica/ui/lib/utils"

export interface PopupSizeProps {
  maximized?: boolean
  onMaximizedChange?: (maximized: boolean) => void
  showMaximizeButton?: boolean
}

interface PopupSizeState {
  maximized: boolean
  setMaximized: (maximized: boolean) => void
}

export const PopupSizeContext = React.createContext<PopupSizeState | null>(null)
export const PopupSizeLifecycleContext = React.createContext(0)

/** Reset presentation only after Base UI accepts and finishes a close. */
export function usePopupSizeLifecycle(onOpenChangeComplete?: (open: boolean) => void) {
  const [closedCount, setClosedCount] = React.useState(0)
  const onComplete = React.useCallback((open: boolean) => {
    if (!open) setClosedCount((count) => count + 1)
    onOpenChangeComplete?.(open)
  }, [onOpenChangeComplete])
  return { closedCount, onComplete }
}

export function usePopupSize({ maximized, onMaximizedChange }: PopupSizeProps) {
  const closedCount = React.useContext(PopupSizeLifecycleContext)
  const [localMaximized, setLocalMaximized] = React.useState(false)
  React.useEffect(() => { setLocalMaximized(false) }, [closedCount])
  const resolvedMaximized = maximized ?? localMaximized
  const setMaximized = React.useCallback((next: boolean) => {
    if (maximized === undefined) setLocalMaximized(next)
    onMaximizedChange?.(next)
  }, [maximized, onMaximizedChange])
  return React.useMemo(() => ({ maximized: resolvedMaximized, setMaximized }), [resolvedMaximized, setMaximized])
}

/** Shared by built-in chrome and custom dialog/sheet headers. */
export function PopupMaximize({ className, onClick, maximizeLabel, restoreLabel, ...props }: React.ComponentProps<typeof Button> & {
  maximizeLabel?: string
  restoreLabel?: string
}) {
  const size = React.useContext(PopupSizeContext)
  const { t } = useTranslation("ui")
  if (!size) throw new Error("PopupMaximize must be rendered inside popup content")
  const label = size.maximized
    ? restoreLabel ?? t(($) => $.restore_popup)
    : maximizeLabel ?? t(($) => $.maximize_popup)
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      {...props}
      type="button"
      data-slot="popup-maximize"
      className={cn("max-sm:size-11 pointer-coarse:size-11", className)}
      aria-label={label}
      title={label}
      aria-pressed={size.maximized}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) size.setMaximized(!size.maximized)
      }}
    >
      {size.maximized ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
    </Button>
  )
}
