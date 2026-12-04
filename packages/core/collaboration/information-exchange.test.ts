// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { CollaborationInformationExchangeSchema, parseCollaborationInformationExchange } from "./information-exchange";
import { noopLogger } from "../logger";
import { setSchemaLogger } from "../api/schema";

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const provenance = { state: "legacy_unlinked", event_id: null, event_sequence: null };
const request = {
  kind: "information_request", handoff_id: id(2), created_at: "2026-12-04T02:02:00.000000Z", provenance,
  actor_user_id: id(4), note: "Which verification code format?", from_user_id: id(4), to_user_id: id(5),
  previous_status: "in_progress", resolution: "returned", requester_user_id: id(4), parent_request_id: null,
  block: { protocol_version: 1, state: "legacy" }, superseded_by_repair_handoff_id: null,
};
const response = {
  kind: "information_return", handoff_id: id(3), created_at: "2026-12-04T02:03:00.000000Z", provenance,
  actor_user_id: id(5), note: "Numbers only.", from_user_id: id(5), to_user_id: id(4), previous_status: "blocked",
  resolution: "returned", consumed_request_id: id(2), restored_status: null, return_status_fallback: null,
};
const pair = {
  protocol_version: 1, issue_id: id(1), collaboration_revision: "3", lifecycle_epoch: "1", state: "available",
  selected_handoff_id: id(3), request, response,
  accounts: [{ user_id: id(4), name: "yanfa1", avatar_url: "", external: false }, { user_id: id(5), name: "11052", avatar_url: "", external: true }],
};

describe("information exchange contract", () => {
  it("retains an exactly linked pair from either request or return selection", () => {
    expect(CollaborationInformationExchangeSchema.parse(pair)).toEqual(pair);
    expect(CollaborationInformationExchangeSchema.parse({ ...pair, selected_handoff_id: id(2) })).toMatchObject({ request, response });
  });

  it("retains active requests and real legacy replies without inventing a question", () => {
    const active = { ...pair, selected_handoff_id: id(2), request: { ...request, resolution: "open" }, response: null };
    expect(CollaborationInformationExchangeSchema.parse(active)).toEqual(active);
    const legacy = { ...pair, request: null, response: { ...response, consumed_request_id: null } };
    expect(CollaborationInformationExchangeSchema.parse(legacy)).toEqual(legacy);
  });

  it.each([
    { response: { ...response, consumed_request_id: id(9) } },
    { selected_handoff_id: id(9) },
    { selected_handoff_id: null },
    { request: null, response: null, accounts: [] },
    { request: response },
    { response: request },
    { request: { handoff_id: id(2), kind: "information_request", created_at: request.created_at,
      provenance: { state: "unavailable", event_id: null, event_sequence: null, reason_code: "information_context_unavailable" } } },
    { accounts: [...pair.accounts, pair.accounts[0]] },
    { accounts: [...pair.accounts, { ...pair.accounts[0], user_id: id(9) }] },
    { unknown: "private extra" },
  ])("rejects an unbound or malformed exchange %j", (patch) => {
    expect(CollaborationInformationExchangeSchema.safeParse({ ...pair, ...patch }).success).toBe(false);
  });

  it("keeps no-history and unavailable results content-free and distinct", () => {
    const none = { ...pair, state: "none", selected_handoff_id: null, request: null, response: null, accounts: [] };
    expect(CollaborationInformationExchangeSchema.parse(none)).toEqual(none);
    const unavailable = { ...none, state: "unavailable", selected_handoff_id: id(8) };
    expect(CollaborationInformationExchangeSchema.parse(unavailable)).toEqual(unavailable);
    for (const patch of [{ request }, { response }, { accounts: pair.accounts }]) {
      expect(CollaborationInformationExchangeSchema.safeParse({ ...unavailable, ...patch }).success).toBe(false);
    }
    expect(CollaborationInformationExchangeSchema.safeParse({ ...none, selected_handoff_id: id(2) }).success).toBe(false);
  });

  it("redacts malformed content from parser diagnostics", () => {
    const warn = vi.fn(); setSchemaLogger({ ...noopLogger, warn });
    try {
      expect(parseCollaborationInformationExchange({ ...pair, selected_handoff_id: "PRIVATE_SENTINEL" })).toBeNull();
      expect(warn).toHaveBeenCalledOnce();
      expect(JSON.stringify(warn.mock.calls)).not.toContain("PRIVATE_SENTINEL");
    } finally { setSchemaLogger(noopLogger); }
  });
});
