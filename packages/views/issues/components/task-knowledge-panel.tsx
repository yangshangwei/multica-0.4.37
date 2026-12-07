import { useState } from "react";
import { useCollaborationScope } from "@multica/core/collaboration";
import { useTaskKnowledgePreparation } from "@multica/core/issues";
import { accountPath } from "@multica/core/paths/account";
import { Button } from "@multica/ui/components/ui/button";
import { AppLink } from "../../navigation";
import { useT } from "../../i18n";

/** Only ordinary issue callers supply this scope; opening the disclosure starts the read. */
export function TaskKnowledgePanel({ workspaceId, issueId, taskId }: { workspaceId: string; issueId: string; taskId: string }) {
  const { t } = useT("issues");
  const scope = useCollaborationScope();
  const [open, setOpen] = useState(false);
  const query = useTaskKnowledgePreparation(scope, workspaceId, issueId, taskId, open);
  const value = open && !query.isError ? query.data?.value : undefined;
  return <details className="min-w-0 rounded-md border p-3 text-body" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">{t(($) => $.taskKnowledge.title)}</summary>
    {open && <div className="mt-3 max-h-80 space-y-3 overflow-auto [overflow-wrap:anywhere]">
      <p className="text-caption text-muted-foreground">{t(($) => $.taskKnowledge.description)}</p>
      {query.isPending && <p role="status">{t(($) => $.taskKnowledge.loading)}</p>}
      {query.isError && <div role="alert"><p>{t(($) => $.taskKnowledge.unavailable)}</p><Button variant="outline" size="sm" onClick={() => void query.refetch()}>{t(($) => $.taskKnowledge.retry)}</Button></div>}
      {value?.record_state === "not_recorded" && <p>{t(($) => $.taskKnowledge.notRecorded)}</p>}
      {value?.record_state === "unavailable" && <p>{t(($) => $.taskKnowledge.unavailable)}</p>}
      {value?.record_state === "recorded" && value.preparations.map((preparation) => <section className="space-y-2" key={preparation.claim_generation}>
        <h4 className="font-medium">{t(($) => $.taskKnowledge.claim, { generation: preparation.claim_generation })}</h4>
        {preparation.state === "claimed" ? <p>{t(($) => $.taskKnowledge.claimed)}</p> : <>
          <p>{t(($) => $.taskKnowledge.prepared)}{preparation.prepared_at && <> · <time dateTime={preparation.prepared_at}>{preparation.prepared_at}</time></>}</p>
          {preparation.entries_access === "restricted" ? <p>{t(($) => $.taskKnowledge.restricted)}</p> : preparation.entries.length === 0 ? <p>{t(($) => $.taskKnowledge.empty)}</p> : <ul className="space-y-3">
            {preparation.entries.map((entry) => <li key={entry.candidate_id} className="space-y-1">
              <p>{entry.summary}</p><p className="text-caption text-muted-foreground">{t(($) => $.taskKnowledge.version, { version: entry.version })} · {t(($) => $.taskKnowledge.targets[entry.target_label])} · {t(($) => $.taskKnowledge.currentStatus[entry.current_status])}</p>
              <AppLink className="text-caption underline underline-offset-4" href={accountPath({ view: "participating", issueId: entry.source_issue_id })}>{t(($) => $.taskKnowledge.source)}</AppLink>
            </li>)}
          </ul>}
          {preparation.attempts.map((attempt) => <div key={attempt.sequence} className="space-y-1 text-caption">
            <p className="font-medium">{t(($) => $.taskKnowledge.attempt, { sequence: attempt.sequence })}</p>
            <ul>{attempt.authorized && <li>{t(($) => $.taskKnowledge.authorized)}</li>}{attempt.process_started && <li>{t(($) => $.taskKnowledge.started)}</li>}{attempt.session_observed && <li>{t(($) => $.taskKnowledge.session)}</li>}<li>{t(($) => $.taskKnowledge.outcomes[attempt.outcome])}</li></ul>
          </div>)}
        </>}
      </section>)}
    </div>}
  </details>;
}
