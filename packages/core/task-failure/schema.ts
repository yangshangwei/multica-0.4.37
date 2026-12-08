import { z } from "zod";

const bounded = (bytes: number) => z.string().refine((value) => !value.includes("\0") && new TextEncoder().encode(value).length <= bytes);
const short = bounded(256);
export const FailureDiagnosticSummarySchema = z.object({
  version: z.literal(1),
  reason: short,
  detail_code: short.optional(),
  evidence_source: z.enum(["structured_error", "known_error_text", "configuration_probe", "fallback"]),
});
export const OptionalFailureDiagnosticSummarySchema = FailureDiagnosticSummarySchema.nullish().catch(undefined);
export const FailureDiagnosticSchema = FailureDiagnosticSummarySchema.extend({
  stage: z.enum(["prepare", "launch", "initialize", "model_resolution", "inference", "transport", "unknown"]),
  runtime_tool: bounded(64).optional(),
  runtime_version: short.nullish(),
  configured_model: short.nullish(),
  resolved_model: short.nullish(),
  model_source: z.enum(["explicit", "runtime_default", "unknown"]),
  model_provider: short.nullish(),
  upstream_code: short.nullish(),
  http_status: z.number().int().min(100).max(599).nullish(),
  upstream_request_id: short.nullish(),
  raw_message: bounded(4096).optional(),
  probe: z.object({
    status: z.enum(["not_run", "confirmed", "inconclusive", "timeout", "unsupported"]),
    finding: short.optional(),
  }).optional(),
});
export const OptionalFailureDiagnosticSchema = FailureDiagnosticSchema.nullish().catch(null);
