import { Button } from "@multica/ui/components/ui/button";
import { useT } from "../i18n";

export interface CollaborationDiscussionSummary {
  count: number;
  coverage: "complete" | "partial" | "unavailable";
  onView: () => void;
}

export function CollaborationDiscussionNotice({ summary, onView, disabled = false }: {
  summary: CollaborationDiscussionSummary; onView?: () => void; disabled?: boolean;
}) {
  const { t } = useT("collaboration");
  if (summary.coverage !== "unavailable" && summary.count === 0) return null;
  return <div className="min-w-0 space-y-1 text-caption text-muted-foreground [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span>{summary.coverage === "unavailable" ? t(($) => $.discussionNotice.unavailable)
        : summary.coverage === "complete" ? t(($) => $.detail.pendingThreads, { count: summary.count })
          : t(($) => $.detail.pendingThreadsLoaded, { count: summary.count })}</span>
      <Button type="button" variant="link" size="sm" disabled={disabled} className="h-auto max-w-full whitespace-normal px-0 py-1 text-caption underline underline-offset-4 pointer-coarse:min-h-11" onClick={onView ?? summary.onView}>{t(($) => $.discussionNotice.view)}</Button>
    </div>
    {summary.count > 0 && summary.coverage !== "unavailable" && <p>{t(($) => $.discussionNotice.hint)}</p>}
  </div>;
}
