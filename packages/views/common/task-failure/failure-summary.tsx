"use client";
import { failurePresentation, type FailureDiagnosticSummary } from "@multica/core/task-failure";
import { useT } from "../../i18n";

export function useFailureLabel(summary?: FailureDiagnosticSummary | null, legacyReason?: string | null) {
  const { t } = useT("common");
  const key = failurePresentation(summary, legacyReason);
  return t(($) => $.task_failure.reasons[key]);
}
export function FailureSummary({ summary, legacyReason, advice = false }: {
  summary?: FailureDiagnosticSummary | null; legacyReason?: string | null; advice?: boolean;
}) {
  const { t } = useT("common");
  const key = failurePresentation(summary, legacyReason);
  return <div className="min-w-0 break-words text-body">
    <p role="status" className="text-destructive">{t(($) => $.task_failure.reasons[key])}</p>
    {advice && <p className="mt-1 text-muted-foreground">{t(($) => $.task_failure.advice[key])}</p>}
  </div>;
}
