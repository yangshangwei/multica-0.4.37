// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AgentTaskSchema, ChatMessageSchema, InboxItemListSchema } from "../api/schemas";
import { FailureDiagnosticSchema, OptionalFailureDiagnosticSchema } from "./schema";
import { failureCopyText, failurePresentation } from "./presentation";

const diagnostic = { version: 1, reason: "agent_error.missing_config", detail_code: "provider_not_configured", evidence_source: "configuration_probe", stage: "model_resolution", model_source: "runtime_default", resolved_model: "anthropic/synthetic", raw_message: "Provider not found", probe: { status: "confirmed" } };
describe("failure diagnostics boundary", () => {
  it.each([undefined, null, {}, { ...diagnostic, version: 9 }, "invalid", { ...diagnostic, raw_message: "x".repeat(4097) }, { ...diagnostic, runtime_tool: "a\0b" }])("preserves host records when optional diagnostic is invalid: %j", (bad) => {
    expect(OptionalFailureDiagnosticSchema.parse(bad) ?? null).toBeNull();
    expect(AgentTaskSchema.parse({ id: "task", failure_diagnostic_summary: bad }).id).toBe("task");
    expect(ChatMessageSchema.parse({ id: "message", chat_session_id: "chat", failure_diagnostic_summary: bad }).id).toBe("message");
    expect(InboxItemListSchema.parse([{ id: "inbox", workspace_id: "ws", recipient_type: "user", recipient_id: "user", type: "quick_create_failed", severity: "error", title: "failed", read: false, archived: false, created_at: "today", failure_diagnostic_summary: bad }])).toHaveLength(1);
  });
  it("counts UTF-8 bytes and ignores extra content", () => {
    expect(FailureDiagnosticSchema.safeParse({ ...diagnostic, configured_model: "中".repeat(86) }).success).toBe(false);
    expect(FailureDiagnosticSchema.parse({ ...diagnostic, configuration: "secret" })).not.toHaveProperty("configuration");
  });
  it("never upgrades a legacy 404 model classification", () => {
    expect(failurePresentation(undefined, "agent_error.model_not_found_or_unavailable")).toBe("unknown");
    expect(failurePresentation({ version: 1, reason: "agent_error.model_not_found_or_unavailable", evidence_source: "fallback" })).toBe("unknown");
    expect(failurePresentation({ version: 1, reason: "agent_error.model_not_found_or_unavailable", evidence_source: "structured_error" })).toBe("model");
    expect(failurePresentation({ version: 1, reason: "future", evidence_source: "structured_error" })).toBe("unknown");
  });
  it("preserves the distinction between platform preparation and provider failures", () => {
    expect(failurePresentation(undefined, "skill_bundle_unavailable")).toBe("skills");
    expect(failurePresentation(undefined, "runtime_cli_timeout")).toBe("startup_timeout");
    expect(failurePresentation(undefined, "agent_error.provider_network")).toBe("network");
    expect(failurePresentation({ version: 1, reason: "future", evidence_source: "structured_error", detail_code: "provider_not_configured" })).toBe("unknown");
  });
  it("copies only fixed snapshot fields, never current task config", () => {
    const task = { id: "task", agent_id: "agent", runtime_id: "runtime", issue_id: "", priority: 0,
      status: "failed" as const, result: { token: "private-result" }, error: null,
      dispatched_at: null, started_at: null, completed_at: null, created_at: "2026-12-08" };
    const text = failureCopyText({ task_id: "task", status: "failed", diagnostic: FailureDiagnosticSchema.parse(diagnostic), task });
    expect(text).toContain("anthropic/synthetic");
    expect(text).not.toContain("private-result");
    expect(text).not.toContain("\nprobe:");
  });
});
