import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import { CollaborationAccountSummarySchema } from "./account-schema";
import { CollaborationInformationRequestHistorySchema, CollaborationInformationReturnHistorySchema } from "./information-schema";
import { positiveVersion } from "./version";

const uuid = z.uuid().refine((value) => value !== "00000000-0000-0000-0000-000000000000").transform((value) => value.toLowerCase());

/** One authorized snapshot binds the selected handoff to its exact question and reply. */
export const CollaborationInformationExchangeSchema = z.strictObject({
  protocol_version: z.literal(1), issue_id: uuid,
  collaboration_revision: positiveVersion, lifecycle_epoch: positiveVersion,
  state: z.enum(["none", "available", "unavailable"]), selected_handoff_id: uuid.nullable(),
  request: CollaborationInformationRequestHistorySchema.nullable(),
  response: CollaborationInformationReturnHistorySchema.nullable(),
  accounts: z.array(CollaborationAccountSummarySchema.extend({ user_id: uuid }).strict()).max(8),
}).refine((value) => {
  const { request, response, selected_handoff_id: selected } = value;
  if (value.state !== "available") {
    return request === null && response === null && value.accounts.length === 0 &&
      (value.state !== "none" || selected === null);
  }
  if (selected === null || request === null && response === null ||
    selected !== request?.handoff_id && selected !== response?.handoff_id) return false;
  if (request && response && (request.handoff_id === response.handoff_id || response.consumed_request_id !== request.handoff_id)) return false;
  const accountIds = new Set<string>();
  for (const record of [request, response]) {
    if (!record) continue;
    accountIds.add(record.actor_user_id);
    if (record.from_user_id) accountIds.add(record.from_user_id);
    if (record.to_user_id) accountIds.add(record.to_user_id);
  }
  if (request?.requester_user_id) accountIds.add(request.requester_user_id);
  return new Set(value.accounts.map((account) => account.user_id)).size === value.accounts.length &&
    value.accounts.every((account) => accountIds.has(account.user_id));
});

export type CollaborationInformationExchange = z.infer<typeof CollaborationInformationExchangeSchema>;
export const parseCollaborationInformationExchange = (data: unknown) => parseWithFallback<CollaborationInformationExchange | null>(
  data, CollaborationInformationExchangeSchema, null, { endpoint: "collaboration information exchange", redact: true });
