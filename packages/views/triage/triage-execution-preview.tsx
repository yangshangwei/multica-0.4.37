"use client";

import type { TriageExecutionContext } from "@multica/core/triage";
import { runtimeDisplayLabel } from "@multica/core/runtimes";
import { Button } from "@multica/ui/components/ui/button";
import { localDirectoryLabel } from "../projects/components/local-directory-label";
import { useT } from "../i18n";
import { TRIAGE_CONTROL } from "./triage-ui";

export function TriageExecutionSummary({
  prerequisites,
}: {
  prerequisites: TriageExecutionContext;
}) {
  const { t } = useT("triage");
  const { agent, squad, runtime, project, resources, readiness } =
    prerequisites;
  return (
    <section
      className="space-y-3 rounded-md border border-surface-border p-3"
      aria-label={t(($) => $.execution_summary)}
    >
      <h3 className="text-body font-medium">{t(($) => $.execution_summary)}</h3>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-caption">
        <dt className="text-muted-foreground">
          {t(($) => $.execution_executor)}
        </dt>
        <dd className="break-words">
          {agent?.name ?? t(($) => $.unassigned)}
          {squad && (
            <span className="block text-muted-foreground">
              {t(($) => $.execution_squad_leader, { name: squad.name })}
            </span>
          )}
        </dd>
        <dt className="text-muted-foreground">
          {t(($) => $.execution_runtime)}
        </dt>
        <dd className="break-words">
          {runtime
            ? runtimeDisplayLabel(runtime)
            : agent?.runtime_availability === "online"
              ? t(($) => $.execution_managed_runtime)
              : t(($) => $.unknown)}
        </dd>
        <dt className="text-muted-foreground">{t(($) => $.project)}</dt>
        <dd className="break-words">
          {project?.title ??
            (prerequisites.hasProject ? t(($) => $.unknown) : t(($) => $.none))}
        </dd>
      </dl>
      <div className="space-y-2">
        <h4 className="text-caption font-medium">
          {t(($) => $.execution_resources)}
        </h4>
        {!prerequisites.resourcesKnown ? (
          <p className="text-caption text-muted-foreground">
            {t(
              ($) =>
                $.execution_readiness[
                  readiness === "check_failed" ? "check_failed" : "checking"
                ],
            )}
          </p>
        ) : resources.length === 0 ? (
          <p className="text-caption text-muted-foreground">
            {t(($) => $.execution_no_project_resources)}
          </p>
        ) : (
          <ul className="space-y-2">
            {resources.map((resource) => {
              const ref: Record<string, unknown> = { ...resource.resource_ref };
              if (
                resource.resource_type === "github_repo" &&
                typeof ref.url === "string"
              )
                return (
                  <li className="min-w-0 text-caption" key={resource.id}>
                    <span className="font-medium">
                      {resource.label || t(($) => $.execution_repository)}
                    </span>
                    <span className="block break-all text-muted-foreground">
                      {ref.url}
                      {typeof ref.ref === "string" && ` · ${ref.ref}`}
                    </span>
                  </li>
                );
              if (
                resource.resource_type === "local_directory" &&
                typeof ref.local_path === "string" &&
                typeof ref.daemon_id === "string"
              )
                return (
                  <li className="min-w-0 text-caption" key={resource.id}>
                    <span className="font-medium">
                      {localDirectoryLabel({
                        label: resource.label,
                        resource_ref: {
                          local_path: ref.local_path,
                          daemon_id: ref.daemon_id,
                          label:
                            typeof ref.label === "string"
                              ? ref.label
                              : undefined,
                        },
                      })}
                    </span>
                    <span className="block break-all text-muted-foreground">
                      {ref.local_path}
                    </span>
                    <span className="block text-muted-foreground">
                      {ref.execution_mode === "worktree"
                        ? t(($) => $.execution_worktree)
                        : t(($) => $.execution_in_place)}{" "}
                      ·{" "}
                      {runtime?.daemon_id === ref.daemon_id
                        ? t(($) => $.execution_current_machine)
                        : t(($) => $.execution_configured_machine)}
                    </span>
                  </li>
                );
              return (
                <li key={resource.id} className="text-caption text-destructive">
                  {resource.label ?? t(($) => $.execution_resource_unavailable)}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p
        role="status"
        className={`text-caption ${readiness === "ready" || readiness === "checking" ? "text-muted-foreground" : "text-destructive"}`}
      >
        {t(($) => $.execution_readiness[readiness])}
      </p>
      {(readiness === "check_failed" ||
        readiness === "runtime_unavailable" ||
        readiness === "resource_unavailable") && (
        <Button
          variant="outline"
          className={TRIAGE_CONTROL}
          onClick={prerequisites.retry}
          disabled={prerequisites.isFetching}
        >
          {t(($) => $.retry)}
        </Button>
      )}
    </section>
  );
}
