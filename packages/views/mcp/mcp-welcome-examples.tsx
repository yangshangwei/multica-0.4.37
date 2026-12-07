"use client";

import { ArrowDown, Check, Compass, Orbit, Puzzle, SquareTerminal } from "lucide-react";
import { useT } from "../i18n";
import { McpTemplateIcon } from "../common/mcp-template-icon";
import styles from "./mcp-welcome.module.css";

export function McpServiceExample() {
  const { t } = useT("settings");
  const services = [
    { key: "playwright", name: t(($) => $.mcp.welcome.browser_name), description: t(($) => $.mcp.welcome.browser_description) },
    { key: "postgres-mcp", name: t(($) => $.mcp.welcome.database_name), description: t(($) => $.mcp.welcome.database_description) },
    { key: "markitdown", name: t(($) => $.mcp.welcome.documents_name), description: t(($) => $.mcp.welcome.documents_description) },
  ];

  return (
    <div className={styles.serviceList}>
      <div className={styles.previewHeader}>
        <Compass className="size-4" aria-hidden="true" />
        <span>{t(($) => $.mcp.market.title)}</span>
      </div>
      {services.map((service, index) => (
        <div key={service.key} className={styles.service} data-selected={index === 0}>
          <span aria-hidden="true"><McpTemplateIcon templateKey={service.key} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">{service.name}</p>
            <p className="mt-0.5 text-caption text-muted-foreground">{service.description}</p>
          </div>
          {index === 0 ? <Check className="size-4 shrink-0 text-info-foreground" aria-hidden="true" /> : null}
        </div>
      ))}
    </div>
  );
}

export function McpConfigurationExample() {
  const { t } = useT("settings");
  return (
    <div className={styles.configuration}>
      <div className={styles.previewHeader}>
        <SquareTerminal className="size-4" aria-hidden="true" />
        <span>{t(($) => $.mcp.welcome.configuration_label)}</span>
      </div>
      <dl className={styles.fields}>
        <div>
          <dt>{t(($) => $.mcp.welcome.name_label)}</dt>
          <dd>{t(($) => $.mcp.welcome.server_name)}</dd>
        </div>
        <div>
          <dt>{t(($) => $.mcp.welcome.command_label)}</dt>
          <dd className="font-mono">{t(($) => $.mcp.welcome.command_value)}</dd>
        </div>
        <div>
          <dt>{t(($) => $.mcp.welcome.arguments_label)}</dt>
          <dd className="font-mono">{t(($) => $.mcp.welcome.arguments_value)}</dd>
        </div>
      </dl>
      <p className={styles.configurationNote}>{t(($) => $.mcp.welcome.configuration_note)}</p>
    </div>
  );
}

export function McpAssignmentExample() {
  const { t } = useT("settings");
  return (
    <div className={styles.assignment}>
      <div className={styles.savedServer}>
        <span aria-hidden="true"><McpTemplateIcon templateKey="playwright" /></span>
        <div className="min-w-0">
          <p className="text-body font-medium">{t(($) => $.mcp.welcome.server_name)}</p>
          <p className="mt-0.5 text-caption text-muted-foreground">{t(($) => $.mcp.welcome.workspace_configuration)}</p>
        </div>
      </div>
      <div className={styles.connector} aria-hidden="true"><ArrowDown className="size-4" /></div>
      <div className={styles.agentList}>
        <p className="mb-2 text-caption text-muted-foreground">{t(($) => $.mcp.welcome.assignment_label)}</p>
        <div className={styles.agent}>
          <span className={styles.avatar} aria-hidden="true"><Puzzle className="size-4" /></span>
          <span className="min-w-0 flex-1 text-body font-medium">{t(($) => $.mcp.welcome.selected_agent)}</span>
          <span className={styles.selection} data-selected="true" aria-hidden="true"><Check className="size-3" /></span>
        </div>
        <div className={styles.agent}>
          <span className={styles.avatar} aria-hidden="true"><Orbit className="size-4" /></span>
          <span className="min-w-0 flex-1 text-body">{t(($) => $.mcp.welcome.other_agent)}</span>
          <span className={styles.selection} aria-hidden="true" />
        </div>
      </div>
      <p className={styles.assignmentNote}>{t(($) => $.mcp.welcome.assignment_note)}</p>
    </div>
  );
}
