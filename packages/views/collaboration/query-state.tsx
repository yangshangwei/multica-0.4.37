import { CollaborationRecipientNotFoundError, CollaborationUnavailableError, isCollaborationDenied } from "@multica/core/collaboration";
import { ApiError } from "@multica/core/api";
import { Button } from "@multica/ui/components/ui/button";
import { useT } from "../i18n";

export function CollaborationQueryState({ error, retry, denied = false, loadError }: { error: unknown; retry?: () => void; denied?: boolean; loadError?: string }) {
  const { t } = useT("collaboration");
  return <div role="alert" className="min-w-0 space-y-3 py-6 text-body [overflow-wrap:anywhere]">
    <p>{denied || isCollaborationDenied(error) ? t(($) => $.page.denied) : error instanceof ApiError && error.body && typeof error.body === "object" && "code" in error.body && error.body.code === "collaboration_server_upgrade_required" ? t(($) => $.page.upgradeRequired) : error instanceof CollaborationRecipientNotFoundError ? t(($) => $.workflow.recipientNotFound) : error instanceof CollaborationUnavailableError ? t(($) => $.page.unavailable) : loadError ?? t(($) => $.page.loadError)}</p>
    {retry && <Button variant="outline" className="pointer-coarse:min-h-11" onClick={retry}>{t(($) => $.page.refresh)}</Button>}
  </div>;
}
