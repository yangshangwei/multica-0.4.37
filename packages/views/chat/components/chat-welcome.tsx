"use client";

import { useId, type ReactNode } from "react";
import { Bot, FolderOpen, History, Lightbulb, MessageSquare, Paperclip } from "lucide-react";
import { useT } from "../../i18n";
import styles from "./chat-welcome.module.css";

export function ChatWelcome({ action }: { action: ReactNode }) {
  const { t } = useT("chat");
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
          <div className="mt-6">{action}</div>
          <p className="mt-3 text-caption leading-5 text-muted-foreground">
            {t(($) => $.welcome.start_hint)}
          </p>

          <ul className={styles.features}>
            <li className={styles.feature}>
              <Lightbulb className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.ideas)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.ideas_description)}</p>
              </div>
            </li>
            <li className={styles.feature}>
              <FolderOpen className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.context)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.context_description)}</p>
              </div>
            </li>
            <li className={styles.feature}>
              <History className={styles.featureIcon} aria-hidden="true" />
              <div>
                <h3 className="text-body font-medium">{t(($) => $.welcome.features.continue)}</h3>
                <p className="mt-1 text-caption leading-5 text-muted-foreground">{t(($) => $.welcome.features.continue_description)}</p>
              </div>
            </li>
          </ul>
        </div>

        <figure className={styles.example} aria-labelledby={exampleId}>
          <figcaption id={exampleId} className={styles.exampleHeader}>
            <span className="inline-flex items-center gap-2 text-body font-medium">
              <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" />
              {t(($) => $.welcome.example.title)}
            </span>{" "}
            <span className={styles.exampleLabel}>{t(($) => $.welcome.example.label)}</span>
          </figcaption>
          <div className={styles.conversation}>
            <div className={styles.userMessage}>
              <p className="text-body leading-6">{t(($) => $.welcome.example.request)}</p>
              <span className={styles.attachment}>
                <Paperclip className="size-3.5 shrink-0" aria-hidden="true" />
                {t(($) => $.welcome.example.attachment)}
              </span>
            </div>
            <div className={styles.reply}>
              <span className={styles.avatar} aria-hidden="true"><Bot className="size-5" /></span>
              <div className="min-w-0">
                <p className="text-body font-medium">{t(($) => $.welcome.example.agent)}</p>
                <p className="mt-2 text-body leading-6">{t(($) => $.welcome.example.reply)}</p>
                <ul className={styles.outline}>
                  <li>{t(($) => $.welcome.example.goal)}</li>
                  <li>{t(($) => $.welcome.example.steps)}</li>
                  <li>{t(($) => $.welcome.example.questions)}</li>
                </ul>
                <p className="mt-4 text-body leading-6">{t(($) => $.welcome.example.follow_up)}</p>
              </div>
            </div>
          </div>
          <p className={styles.caption}>{t(($) => $.welcome.example.caption)}</p>
        </figure>
      </div>
    </section>
  );
}
