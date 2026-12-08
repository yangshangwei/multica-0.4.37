import type { z } from "zod";
import type { AgentTask } from "../types/agent";
import type { FailureDiagnosticSchema, FailureDiagnosticSummarySchema } from "./schema";
export type FailureDiagnostic = z.infer<typeof FailureDiagnosticSchema>;
export type FailureDiagnosticSummary = z.infer<typeof FailureDiagnosticSummarySchema>;
export interface FailureDiagnosticResponse {
  task_id: string;
  status: string;
  failure_reason?: string | null;
  completed_at?: string | null;
  diagnostic: FailureDiagnostic | null;
  task: AgentTask;
}
