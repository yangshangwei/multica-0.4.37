import type { FailureDiagnosticResponse, FailureDiagnosticSummary } from "./types";

const reasons = {
  skill_bundle_unavailable: "skills",
  runtime_cli_timeout: "startup_timeout",
  timeout: "timeout",
  "agent_error.agent_timeout": "timeout",
  codex_semantic_inactivity: "idle",
  runtime_offline: "offline",
  runtime_recovery: "restart",
  manual: "cancelled",
  cancelled: "cancelled",
  "agent_error.missing_config": "configuration",
  "agent_error.model_not_found_or_unavailable": "model",
  "agent_error.provider_auth_or_access": "authentication",
  "agent_error.provider_quota_limit": "quota",
  "agent_error.provider_capacity_or_rate_limit": "capacity",
  "agent_error.provider_network": "network",
  "agent_error.runtime_missing_executable": "installation",
  "agent_error.runtime_version_unsupported": "installation",
  "agent_error.context_overflow": "context",
} as const;
export type FailurePresentation = typeof reasons[keyof typeof reasons] | "unknown" | "provider" | "access";

/** A legacy classifier's 404 is not evidence of an unavailable model. */
export function failurePresentation(summary?: FailureDiagnosticSummary | null, legacyReason?: string | null): FailurePresentation {
  if (summary?.reason === "agent_error.missing_config" && summary.evidence_source !== "fallback" && summary.detail_code === "provider_not_configured") return "provider";
  if (summary?.reason === "agent_error.provider_auth_or_access" && summary.evidence_source !== "fallback" && summary.detail_code === "access_denied") return "access";
  const reason = summary?.reason ?? legacyReason ?? "";
  if (reason === "agent_error.model_not_found_or_unavailable" && (!summary || summary.evidence_source === "fallback")) return "unknown";
  return Object.prototype.hasOwnProperty.call(reasons, reason) ? reasons[reason as keyof typeof reasons] : "unknown";
}

/** Explicit allowlist: never copy the task envelope, config, or arbitrary API properties. */
export function failureCopyText(response: FailureDiagnosticResponse): string {
  const d = response.diagnostic;
  const entries: [string, unknown][] = [
    ["task_id", response.task_id], ["status", response.status],
    ["completed_at", response.completed_at], ["failure_reason", response.failure_reason],
  ];
  if (d) entries.push(...([
    "version", "reason", "detail_code", "stage", "evidence_source", "runtime_tool",
    "runtime_version", "configured_model", "resolved_model", "model_source", "model_provider",
    "upstream_code", "http_status", "upstream_request_id", "raw_message",
  ] as const).map((key): [string, unknown] => [key, d[key]]));
  return entries.filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}: ${String(value)}`).join("\n");
}
