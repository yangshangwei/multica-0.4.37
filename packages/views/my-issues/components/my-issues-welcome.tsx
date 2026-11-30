"use client";

import { useId } from "react";
import { BookOpen, Bot, Check, Circle, CircleDashed, ListChecks, PencilLine, Plus, UserRound, UsersRound } from "lucide-react";
import type { MyIssuesScope } from "@multica/core/issues/stores/my-issues-view-store";
import { Button, buttonVariants } from "@multica/ui/components/ui/button";
import { cn } from "@multica/ui/lib/utils";
import { useT } from "../../i18n";
import { AppLink } from "../../navigation";
import styles from "../../issues/components/issue-welcome.module.css";
import exampleStyles from "./my-issues-welcome.module.css";

const STEPS = [
  { key: "assigned", icon: UserRound },
  { key: "created", icon: PencilLine },
  { key: "agents", icon: UsersRound },
] as const;

const EXAMPLES = [
  { key: "member", status: "todo", icon: Circle, actorIcon: UserRound, tone: "text-muted-foreground" },
  { key: "agent", status: "in_progress", icon: CircleDashed, actorIcon: Bot, tone: "text-info-foreground" },
  { key: "squad", status: "done", icon: Check, actorIcon: UsersRound, tone: "text-success-foreground" },
] as const;

export function MyIssuesWelcome({ scope, onCreate, docsHref }: {
  scope: MyIssuesScope;
  onCreate: () => void;
  docsHref: string;
}) {
  const { t } = useT("my-issues");
  const { t: tIssues } = useT("issues");
  const { t: tLayout } = useT("layout");
  const headingId = useId();

  return (
    <section className={styles.welcome} aria-labelledby={headingId}>
      <div className={styles.layout}>
        <div className={styles.intro}>
          <h2 id={headingId} className="text-balance text-display-sm font-semibold tracking-tight @md:text-display">
            {t(($) => $.welcome.title)}
          </h2>
          <p className="mt-4 text-body font-medium">{t(($) => $.welcome.empty[scope])}</p>
          <p className="mt-2 max-w-[48ch] text-pretty text-body-lg leading-7 text-muted-foreground">
            {t(($) => $.welcome.description)}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button type="button" className="min-h-11 gap-2 px-4" onClick={onCreate}>
              <Plus className="size-4" aria-hidden="true" />
              {tLayout(($) => $.sidebar.new_issue)}
            </Button>
            <AppLink href={docsHref} className={cn(buttonVariants({ variant: "ghost" }), "min-h-11 gap-2 px-3")}>
              <BookOpen className="size-4" aria-hidden="true" />
              {t(($) => $.welcome.docs)}
            </AppLink>
          </div>
          <ul className={styles.steps}>
            {STEPS.map(({ key, icon: Icon }) => (
              <li key={key} className={styles.step}>
                <Icon className={styles.stepIcon} aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-body font-medium">{t(($) => $.welcome.steps[key].title)}</h3>
                  <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.steps[key].description)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <figure className={styles.example} aria-label={t(($) => $.welcome.example_label)}>
          <div className={exampleStyles.header}>
            <ListChecks className="mt-0.5 size-5 shrink-0 text-info-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h3 className="text-title font-semibold">{t(($) => $.welcome.example_title)}</h3>
              <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.example_description)}</p>
            </div>
            <span className={cn(styles.exampleLabel, "shrink-0")}>{t(($) => $.welcome.example_label)}</span>
          </div>
          <ul className={exampleStyles.list}>
            {EXAMPLES.map(({ key, status, icon: Icon, actorIcon: ActorIcon, tone }) => (
              <li key={key} className={exampleStyles.row}>
                <Icon className={cn("mt-0.5 size-4 shrink-0", tone)} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-body font-medium [overflow-wrap:anywhere]">{t(($) => $.welcome.examples[key].title)}</p>
                  <p className="mt-2 flex items-start gap-1.5 text-caption leading-5 text-muted-foreground">
                    <ActorIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {t(($) => $.welcome.examples[key].assignee)}
                  </p>
                </div>
                <span className={cn(exampleStyles.status, "text-caption", tone)}>{tIssues(($) => $.status[status])}</span>
              </li>
            ))}
          </ul>
          <figcaption className={cn(styles.caption, "leading-5")}>{t(($) => $.welcome.example_caption)}</figcaption>
        </figure>
      </div>
    </section>
  );
}
