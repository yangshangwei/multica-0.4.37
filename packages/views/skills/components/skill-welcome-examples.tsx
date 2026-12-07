"use client";

import { ArrowDown, Check, Download, FileText, FolderOpen, HardDrive, LayoutTemplate, Orbit, Plus, Puzzle } from "lucide-react";
import { useT } from "../../i18n";
import { SkillIcon } from "../lib/skill-icon";
import styles from "./skill-welcome.module.css";

export function SkillAddingExample() {
  const { t } = useT("skills");
  const methods = [
    { key: "manual", icon: Plus },
    { key: "template", icon: LayoutTemplate },
    { key: "local", icon: FolderOpen },
    { key: "url", icon: Download },
    { key: "runtime", icon: HardDrive },
  ] as const;

  return (
    <div className={styles.methodMenu}>
      {methods.map(({ key, icon: Icon }) => (
        <div key={key} className={styles.method} data-highlighted={key === "url"}>
          <span className={styles.methodIcon} aria-hidden="true"><Icon className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">{t(($) => $.create.method[key].title)}</p>
            <p className="mt-0.5 text-caption text-muted-foreground">{t(($) => $.create.method[key].desc)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkillAssignmentExample() {
  const { t } = useT("skills");
  return (
    <div className={styles.assignment}>
      <div className={styles.skillSummary}>
        <div className="flex min-w-0 items-center gap-2">
          <SkillIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 font-mono text-body font-medium">{t(($) => $.welcome.assignment.skill_name)}</span>
        </div>
        <p className="mt-2 text-body text-muted-foreground">{t(($) => $.welcome.assignment.instruction)}</p>
      </div>
      <div className={styles.connector} aria-hidden="true"><ArrowDown className="size-4" /></div>
      <div className={styles.agentList}>
        <p className="mb-2 text-caption text-muted-foreground">{t(($) => $.welcome.assignment.used_by)}</p>
        <div className={styles.agent}>
          <span className={styles.agentAvatar} aria-hidden="true"><Orbit className="size-4" /></span>
          <span className="min-w-0 flex-1 text-body font-medium">{t(($) => $.welcome.assignment.agent_name)}</span>
          <span className={styles.role}>{t(($) => $.welcome.assignment.reviewer)}</span>
        </div>
        <div className={styles.agent}>
          <span className={styles.agentAvatar} aria-hidden="true"><Puzzle className="size-4" /></span>
          <span className="min-w-0 flex-1 text-body font-medium">{t(($) => $.welcome.assignment.other_agent_name)}</span>
          <span className={styles.role}>{t(($) => $.welcome.assignment.engineer)}</span>
        </div>
        <div className="mt-2 flex items-center gap-2 text-caption text-muted-foreground">
          <Plus className="size-3.5" aria-hidden="true" />{t(($) => $.welcome.assignment.add)}
        </div>
      </div>
    </div>
  );
}

export function SkillReuseExample() {
  const { t } = useT("skills");
  return (
    <div className={styles.reuse}>
      <div className={styles.file}>
        <div className={styles.fileHeader}>
          <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="font-mono text-caption font-medium">{t(($) => $.welcome.reuse.filename)}</span>
          <span className={styles.saved}><Check className="size-3" aria-hidden="true" />{t(($) => $.welcome.reuse.saved)}</span>
        </div>
        <div className={styles.fileContent}>
          <p className="font-semibold">## {t(($) => $.welcome.reuse.checklist)}</p>
          <p>- {t(($) => $.welcome.reuse.tests)}</p>
          <p>- {t(($) => $.welcome.reuse.accessibility)}</p>
          <p className={styles.addedLine}>+ {t(($) => $.welcome.reuse.performance)}</p>
        </div>
      </div>
      <div className={styles.nextRun}>
        <Check className="size-4 shrink-0 text-success-foreground" aria-hidden="true" />
        <span>{t(($) => $.welcome.reuse.next_run)}</span>
      </div>
      <p className="mt-3 text-center text-caption text-muted-foreground">{t(($) => $.welcome.reuse.snapshot)}</p>
    </div>
  );
}
