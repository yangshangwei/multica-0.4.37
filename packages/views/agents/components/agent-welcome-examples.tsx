"use client";

import { Check, Circle, CircleCheck, GitPullRequest, Laptop, MessageSquare, Orbit, Puzzle, Search, UserRound } from "lucide-react";
import { useT } from "../../i18n";
import { ProviderLogo } from "../../runtimes/components/provider-logo";
import styles from "./agent-welcome.module.css";

export function AgentResponsibilityExample() {
  const { t } = useT("agents");
  return (
    <div className={styles.prompt}>
      <p className="text-title-sm font-semibold">{t(($) => $.welcome.setup.question)}</p>
      <div className={styles.promptText}>
        {t(($) => $.welcome.setup.prompt)}
        <span className={styles.caret} aria-hidden="true" />
      </div>
      <div className={styles.chips}>
        <span><Laptop className="size-3.5" aria-hidden="true" />{t(($) => $.welcome.setup.machine)}</span>
        <span><span aria-hidden="true"><ProviderLogo provider="claude" className="size-3.5" /></span>{t(($) => $.welcome.setup.provider)}</span>
        <span>{t(($) => $.welcome.setup.model)}</span>
      </div>
    </div>
  );
}

export function AgentAssignmentExample() {
  const { t } = useT("agents");
  return (
    <div className={styles.assignment}>
      <div className={styles.issue}>
        <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 text-body">
          <span className="mr-2 whitespace-nowrap text-muted-foreground">{t(($) => $.welcome.assignment.issue_id)}</span>
          {t(($) => $.welcome.assignment.issue_title)}
        </p>
      </div>
      <div className={styles.assigneeMenu}>
        <div className="flex items-center gap-2 border-b border-surface-border px-3 py-2.5 text-body text-muted-foreground">
          <Search className="size-3.5" aria-hidden="true" />
          {t(($) => $.welcome.assignment.search)}
        </div>
        <div className="p-1.5">
          <p className="px-2 py-1 text-caption text-muted-foreground">{t(($) => $.page.title)}</p>
          <div className="flex items-center gap-2 rounded-md bg-muted px-2 py-2 text-body font-medium">
            <Puzzle className="size-4 text-success-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">{t(($) => $.welcome.people.agent)}</span>
            <Check className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 px-2 py-2 text-body text-muted-foreground">
            <Orbit className="size-4" aria-hidden="true" />{t(($) => $.welcome.people.other_agent)}
          </div>
          <p className="px-2 pb-1 pt-2 text-caption text-muted-foreground">{t(($) => $.welcome.assignment.members)}</p>
          <div className="flex items-center gap-2 px-2 py-2 text-body text-muted-foreground">
            <UserRound className="size-4" aria-hidden="true" />{t(($) => $.welcome.people.member)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AgentDeliveryExample() {
  const { t } = useT("agents");
  return (
    <div className={styles.delivery}>
      <div className="flex items-center gap-2 border-b border-surface-border px-4 py-3 text-caption text-muted-foreground">
        <MessageSquare className="size-3.5" aria-hidden="true" />
        {t(($) => $.welcome.delivery.thread)}
      </div>
      <div className="flex items-start gap-2.5 p-4">
        <span className={styles.avatar} aria-hidden="true"><Puzzle className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-body font-semibold">{t(($) => $.welcome.people.agent)}</span>
            <span className="text-caption text-muted-foreground">{t(($) => $.welcome.delivery.just_now)}</span>
          </div>
          <p className="mt-2 text-body">{t(($) => $.welcome.delivery.result)}</p>
          <div className="mt-3 inline-flex items-center gap-1.5 text-caption font-medium text-info-foreground">
            <GitPullRequest className="size-3.5" aria-hidden="true" />
            {t(($) => $.welcome.delivery.review)}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-surface-border px-4 py-3 text-caption text-muted-foreground">
        <CircleCheck className="size-3.5 text-success-foreground" aria-hidden="true" />
        {t(($) => $.welcome.delivery.status)}
      </div>
    </div>
  );
}
