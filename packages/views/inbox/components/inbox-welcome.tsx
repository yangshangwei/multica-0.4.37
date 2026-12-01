"use client";

import { useId } from "react";
import { Archive, AtSign, Bell, CheckCheck, CircleCheck, Clock, Inbox, ListTodo, UserRound } from "lucide-react";
import { Button } from "@multica/ui/components/ui/button";
import { useT } from "../../i18n";
import styles from "./inbox-welcome.module.css";

export function InboxWelcome({ onOpenIssues, onOpenSnoozed }: {
  onOpenIssues: () => void;
  onOpenSnoozed: () => void;
}) {
  const { t } = useT("inbox");
  const headingId = useId();
  const exampleId = useId();

  return (
    <section className={styles.welcome} aria-labelledby={headingId}>
      <div className={styles.layout}>
        <div className={styles.intro}>
          <h2 id={headingId} className="text-balance text-display-sm font-semibold tracking-tight @md:text-display">
            {t(($) => $.welcome.title)}
          </h2>
          <p className="mt-4 text-pretty text-body-lg leading-7 text-muted-foreground">
            {t(($) => $.welcome.description)}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button className="min-h-11 gap-2 px-4" onClick={onOpenIssues}>
              <ListTodo className="size-4" aria-hidden="true" />
              {t(($) => $.welcome.open_issues)}
            </Button>
            <Button variant="ghost" className="min-h-11 gap-2 px-3" onClick={onOpenSnoozed}>
              <Clock className="size-4" aria-hidden="true" />
              {t(($) => $.welcome.open_snoozed)}
            </Button>
          </div>

          <ul className={styles.features}>
            <li className={styles.feature}>
              <Bell className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.progress)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.progress_description)}</p>
              </div>
            </li>
            <li className={styles.feature}>
              <AtSign className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.respond)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.respond_description)}</p>
              </div>
            </li>
            <li className={styles.feature}>
              <Archive className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.organize)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.organize_description)}</p>
              </div>
            </li>
          </ul>
        </div>

        <figure className={styles.example} aria-labelledby={exampleId}>
          <figcaption id={exampleId} className={styles.exampleHeader}>
            <span className="inline-flex items-center gap-2 text-body font-medium">
              <Inbox className="size-4 text-muted-foreground" aria-hidden="true" />
              {t(($) => $.welcome.example.title)}
            </span>{" "}
            <span className={styles.exampleLabel}>{t(($) => $.welcome.example.label)}</span>
          </figcaption>
          <ul className={styles.notifications}>
            <li className={styles.notification}>
              <span className={styles.avatar} aria-hidden="true"><UserRound className="size-4" /></span>
              <div className="min-w-0">
                <p className="text-caption text-muted-foreground">{t(($) => $.types.issue_assigned)}</p>
                <h3 className="mt-1 text-body font-medium">{t(($) => $.welcome.example.assigned_title)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.example.assigned_body)}</p>
              </div>
            </li>
            <li className={styles.notification}>
              <span className={styles.avatar} aria-hidden="true"><AtSign className="size-4" /></span>
              <div className="min-w-0">
                <p className="text-caption text-muted-foreground">{t(($) => $.types.mentioned)}</p>
                <h3 className="mt-1 text-body font-medium">{t(($) => $.welcome.example.mentioned_title)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.example.mentioned_body)}</p>
              </div>
            </li>
            <li className={styles.notification}>
              <span className={styles.avatar} aria-hidden="true"><CircleCheck className="size-4" /></span>
              <div className="min-w-0">
                <p className="text-caption text-muted-foreground">{t(($) => $.types.agent_completed)}</p>
                <h3 className="mt-1 text-body font-medium">{t(($) => $.welcome.example.completed_title)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.example.completed_body)}</p>
              </div>
            </li>
          </ul>
          <div className={styles.caption}>
            <CheckCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{t(($) => $.welcome.example.caption)}</p>
          </div>
        </figure>
      </div>
    </section>
  );
}
