import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import { positiveVersion } from "./version";
import { collaborationTextByteLength as bytes } from "./text-limits";

const uuid = z.uuid().transform((value) => value.toLowerCase());
export const PersonalWorkTargetSchema = z.object({
  id: uuid, workspace_id: uuid, workspace_slug: z.string().min(1),
  identifier: z.string().min(1), title: z.string(),
});
export const PersonalWorkIssueSchema = z.discriminatedUnion("state", [
  z.object({ personal_work_issue_version: z.literal(1), state: z.literal("create") }),
  z.object({ personal_work_issue_version: z.literal(1), state: z.literal("available"), request_id: uuid, work_issue: PersonalWorkTargetSchema }),
  z.object({ personal_work_issue_version: z.literal(1), state: z.literal("unavailable"), request_id: uuid }),
]);
export const PersonalWorkSourceSchema = z.object({
  personal_work_issue_version: z.literal(1), collaboration_issue_id: uuid, identifier: z.string().min(1),
}).nullable();
export const PersonalWorkCreationInputSchema = z.strictObject({
  request_id: uuid,
  expected_collaboration_revision: positiveVersion, expected_lifecycle_epoch: positiveVersion,
  expected_participant_epoch: positiveVersion, expected_account_epoch: positiveVersion,
  target_workspace_id: uuid, agent_id: uuid,
  title: z.string().trim().min(1).refine((value) => bytes(value) <= 1024, "Title exceeds 1024 UTF-8 bytes"),
  description: z.string().refine((value) => bytes(value) <= 1_048_576, "Description exceeds 1 MiB"),
  status: z.string().min(1), priority: z.string().min(1), allow_duplicate: z.boolean(),
}).refine((value) => bytes(JSON.stringify(value)) <= 2_097_152, "Request exceeds 2 MiB");
export type PersonalWorkIssue = z.infer<typeof PersonalWorkIssueSchema>;
export type PersonalWorkSource = NonNullable<z.infer<typeof PersonalWorkSourceSchema>>;
export type PersonalWorkCreationInput = z.infer<typeof PersonalWorkCreationInputSchema>;
export function parsePersonalWorkIssue(value: unknown): PersonalWorkIssue | null {
  return parseWithFallback<PersonalWorkIssue | null>(value, PersonalWorkIssueSchema, null, { endpoint: "collaboration/my-work-issue", redact: true });
}
export function parsePersonalWorkSource(value: unknown): PersonalWorkSource | null {
  return parseWithFallback<PersonalWorkSource | null>(value, PersonalWorkSourceSchema, null, { endpoint: "issues/my-collaboration", redact: true });
}
