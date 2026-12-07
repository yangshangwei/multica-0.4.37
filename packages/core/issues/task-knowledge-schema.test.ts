// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseTaskKnowledgePreparation, TaskKnowledgePreparationSchema } from "./task-knowledge-schema";
const id = "00000000-0000-4000-8000-000000000001";
const base = { projection_version: 1, task_id: id, projection_checked_at: "2026-12-07T00:00:00Z", valid_until: "2026-12-07T00:00:30Z", next_expiry_at: null, record_state: "not_recorded", preparations: [] };
const prepared = { claim_generation: "9007199254740993", state: "prepared", prepared_at: "2026-12-06T00:00:00Z", entries_access: "available", entries: [], attempts: [] };
it("preserves absent, claimed, prepared empty and restricted as different facts", () => {
  expect(parseTaskKnowledgePreparation(base, id).record_state).toBe("not_recorded");
  for (const p of [prepared, { ...prepared, state: "claimed", prepared_at: null }, { ...prepared, entries_access: "restricted" }]) {
    expect(parseTaskKnowledgePreparation({ ...base, record_state: "recorded", preparations: [p] }, id).preparations[0]).toEqual(p);
  }
});
it.each([
  { ...base, next_expiry_at: undefined }, { ...base, projection_version: 2 }, { ...base, protocol_version: 1 },
  { ...base, preparations: [prepared] }, { ...base, record_state: "recorded" },
  { ...base, record_state: "recorded", preparations: [{ ...prepared, state: "claimed" }] },
  { ...base, valid_until: "2026-12-07T00:01:00Z" }, { ...base, manifest: "PRIVATE" },
])("refuses incomplete or contradictory facts and private fields", (value) => expect(() => parseTaskKnowledgePreparation(value, id)).toThrow("response is unavailable"));
it("accepts the whole retained claim/attempt bound without truncating", () => {
  const attempts = Array.from({ length: 32 }, (_, i) => ({ sequence: i + 1, authorized: true, process_started: false, session_observed: false, outcome: "open" }));
  const value = { ...base, record_state: "recorded", preparations: Array.from({ length: 32 }, (_, i) => ({ ...prepared, claim_generation: String(i + 1), attempts })) };
  expect(parseTaskKnowledgePreparation(value, id).preparations).toHaveLength(32);
  expect(TaskKnowledgePreparationSchema.safeParse({ ...value, preparations: [...value.preparations, prepared] }).success).toBe(false);
});
describe("facts never imply inputs received", () => {
  it.each([{ process_started: false, session_observed: true, outcome: "open" }, { process_started: false, session_observed: false, outcome: "ended" }, { process_started: true, session_observed: false, outcome: "not_started" }, { process_started: true, session_observed: true, outcome: "open", model_received: true }])("rejects impossible or invented observations", (a) => {
    expect(TaskKnowledgePreparationSchema.safeParse({ ...base, record_state: "recorded", preparations: [{ ...prepared, attempts: [{ sequence: 1, authorized: true, ...a }] }] }).success).toBe(false);
  });
});
