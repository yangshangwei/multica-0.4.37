import type { CollaborationIssue, deriveCollaborationDetailState } from "@multica/core/collaboration";
import { Lightbulb } from "lucide-react";
import { useT } from "../i18n";

export function CollaborationNextStep({ issue, viewerId, state }: {
  issue: CollaborationIssue; viewerId: string; state: ReturnType<typeof deriveCollaborationDetailState>;
}) {
  const { t } = useT("collaboration");
  const actions = [state.primary, ...state.secondary];
  const request = issue.current_information_request;
  const writable = issue.human_delivery_version === 1 && issue.write_context != null;
  const handler = issue.handler.user_id.toLowerCase() === viewerId.toLowerCase();
  let message: string;
  if (state.stage === "completed") message = t(($) => $.nextStep.completed);
  else if (state.stage === "cancelled") message = t(($) => $.nextStep.cancelled);
  else if (state.informationReturnBlocked) message = issue.information_workflow?.managed === true
    ? t(($) => $.nextStep.repair) : t(($) => $.nextStep.checkHandoff);
  else if (request) message = actions.includes("return_information")
    ? t(($) => $.nextStep.returnInformation, { name: request.requester.name })
    : t(($) => $.nextStep.information, { recipient: request.recipient.name, requester: request.requester.name });
  else if (state.stage === "waiting_information") message = t(($) => $.nextStep.repair);
  else if (state.canAccept) message = t(($) => $.nextStep.accept);
  else if (state.stage === "pending_acceptance" && issue.creator.user_id.toLowerCase() === viewerId.toLowerCase()) message = t(($) => $.nextStep.unavailable);
  else if (state.stage === "pending_acceptance") message = t(($) => $.nextStep.waitingAcceptance, { name: issue.creator.name });
  else if (state.stage === "legacy_review") message = t(($) => $.nextStep.legacy);
  else if (issue.status_category === "blocked") message = handler ? t(($) => $.nextStep.blockedSelf) : t(($) => $.nextStep.blocked, { name: issue.handler.name });
  else if (state.revisionReason && !handler) message = t(($) => $.nextStep.waitingRevision, { name: issue.handler.name });
  else if (state.revisionReason && actions.includes("submit_acceptance")) message = t(($) => $.nextStep.revise);
  else if (state.canSelfComplete) message = t(($) => $.nextStep.self);
  else if (state.primary === "change_status" && ["backlog", "todo"].includes(issue.status_category)) message = t(($) => $.nextStep.start);
  else if (!handler && ["backlog", "todo"].includes(issue.status_category)) message = t(($) => $.nextStep.waitingStart, { name: issue.handler.name });
  else if (actions.includes("submit_acceptance")) message = t(($) => $.nextStep.working, { name: issue.creator.name });
  else message = handler ? t(($) => $.nextStep.unavailable) : t(($) => $.nextStep.waitingHandler, { name: issue.handler.name });
  return <div className="min-w-0 space-y-1 text-caption [overflow-wrap:anywhere]">
    {state.stage !== "completed" && state.stage !== "cancelled" && <h3 className="flex items-center gap-1.5 text-label font-semibold text-brand">
      <Lightbulb aria-hidden className="size-3.5" />{t(($) => $.nextStep.title)}
    </h3>}
    <p className="text-body text-foreground">{message}</p>
    {!writable && state.stage !== "completed" && state.stage !== "cancelled" && <p className="text-muted-foreground">{t(($) => $.nextStep.readonly)}</p>}
  </div>;
}
