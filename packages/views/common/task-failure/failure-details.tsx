"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@multica/core/api";
import { useCurrentWorkspace, useWorkspacePaths } from "@multica/core/paths";
import { useNavigation } from "../../navigation";
import { agentDetailOptions } from "@multica/core/workspace/queries";
import { useAgentPermissions } from "@multica/core/permissions";
import { failureCopyText, useFailureDiagnostic, type FailureDiagnosticSummary } from "@multica/core/task-failure";
import { Button } from "@multica/ui/components/ui/button";
import { copyText } from "@multica/ui/lib/clipboard";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { TranscriptButton } from "../task-transcript/transcript-button";
import { FailureSummary } from "./failure-summary";

export function FailureDetails({ taskId, summary, legacyReason, showTranscript = false, workspaceId, showExplanation = true }: {
  taskId: string; summary?: FailureDiagnosticSummary | null; legacyReason?: string | null; showTranscript?: boolean; workspaceId?: string; showExplanation?: boolean;
}) {
  const { t } = useT("common");
  const [open, setOpen] = useState(false);
  return <div className="space-y-2 text-body" data-testid="failure-diagnostic">
    <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{t(($) => $.task_failure.details)}</Button>
    {open && <AuthorizedDetails taskId={taskId} summary={summary} legacyReason={legacyReason} showTranscript={showTranscript} workspaceId={workspaceId} showExplanation={showExplanation} />}
  </div>;
}
function AuthorizedDetails({ taskId, summary, legacyReason, showTranscript, workspaceId, showExplanation }: {
  taskId: string; summary?: FailureDiagnosticSummary | null; legacyReason?: string | null; showTranscript: boolean; workspaceId?: string; showExplanation: boolean;
}) {
  const { t } = useT("common");
  const workspace = useCurrentWorkspace();
  const wsId = workspaceId ?? workspace?.id ?? "";
  const query = useFailureDiagnostic(wsId, taskId);
  // Never render stale cached content while revalidating on open or after an error.
  if (query.isError) {
    const status = query.error instanceof ApiError ? query.error.status : 0;
    return <div role="alert"><p>{status === 403 || status === 401 ? t(($) => $.task_failure.denied) : status === 404 ? t(($) => $.task_failure.unavailable) : t(($) => $.task_failure.error)}</p>
      <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>{t(($) => $.task_failure.retry)}</Button></div>;
  }
  if (!query.data || query.isFetching) return <p role="status">{t(($) => $.task_failure.loading)}</p>;
  const response = query.data;
  return <div className="space-y-3 break-words">
    {showExplanation && response.status === "failed" && <FailureSummary summary={response.diagnostic ?? summary} legacyReason={legacyReason} advice />}
    {!response.diagnostic && <p>{t(($) => $.task_failure.missing)}</p>}
    <p className="text-caption text-muted-foreground">{t(($) => $.task_failure.computer)}</p>
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-caption">{failureCopyText(response)}</pre>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onClick={async () => {
        // The click rechecks authority; clipboard is never populated from a stale snapshot.
        const fresh = await query.refetch();
        if (fresh.isError || !fresh.data) return;
        const copied = await copyText(failureCopyText(fresh.data));
        if (copied) toast.success(t(($) => $.task_failure.copied));
        else toast.error(t(($) => $.task_failure.copy_failed));
      }}>{t(($) => $.task_failure.copy)}</Button>
      {response.task.agent_id && <AgentAction agentId={response.task.agent_id} wsId={wsId} />}
      {showTranscript && <TranscriptButton task={response.task} agentName="" title={t(($) => $.task_failure.transcript)} />}
    </div>
  </div>;
}
function AgentAction({ agentId, wsId }: { agentId: string; wsId: string }) {
  const { t } = useT("common");
  const paths = useWorkspacePaths();
  const { push } = useNavigation();
  const { data, isError, isFetching } = useQuery({ ...agentDetailOptions(wsId, agentId), staleTime: 0, gcTime: 0 });
  const permissions = useAgentPermissions(isError ? null : data ?? null, wsId);
  if (!paths || isFetching || permissions.isLoading || !permissions.canEdit.allowed) return null;
  return <Button size="sm" variant="outline" onClick={() => push(paths.agentDetail(agentId))}>{t(($) => $.task_failure.agent)}</Button>;
}
