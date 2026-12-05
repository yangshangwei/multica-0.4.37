// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ConversionCommitInputSchema, ConversionResultSchema, parseConversionResult } from "./conversion-schema";
const id = "11111111-1111-4111-8111-111111111111";
const identity = { protocol_version: 1, actor_user_id: id, source_workspace_id: id, issue_id: id, request_id: id };
const success = { ...identity, operation_kind: "conversion_commit", outcome: "converted", code: "issue_converted", mode: "convert", preparation_id: id, event_id: id, event_seq: "1", issue_revision: "9007199254740993", collaboration_revision: "1" };
describe("conversion wire", () => {
  it("preserves BIGINT revisions and rejects unsafe wire variants", () => {
    expect(ConversionResultSchema.parse(success)).toMatchObject({ issue_revision: "9007199254740993" });
    for (const revision of [1, "0", "01", "-1", "1e2", "9223372036854775808"]) expect(parseConversionResult({ ...success, issue_revision: revision })).toBeNull();
  });
  it("does not turn generic errors or incomplete replies into a final receipt", () => {
    expect(parseConversionResult({ code: "operation_not_found" })).toBeNull();
    expect(parseConversionResult({ ...success, code: "unknown" })).toBeNull();
    expect(parseConversionResult({ ...identity, code: "operation_not_found" })).not.toBeNull();
    expect(parseConversionResult({ ...identity, code: "operation_incomplete", operation_kind: "conversion_commit" })).toBeNull();
  });
  it("rejects admission fields in ordinary conversion and an orphan iteration version", () => {
    const input = { protocol_version: 1, mode: "convert", expected_issue_revision: "1", preparation_id: id, expected_preparation_revision: "1", confirmed_snapshot_token: "snapshot", share_scope: "whole_task", sharing_confirmed: true, handler_user_id: id };
    expect(ConversionCommitInputSchema.safeParse(input).success).toBe(true);
    expect(ConversionCommitInputSchema.safeParse({ ...input, acceptance_fields: {} }).success).toBe(false);
    expect(ConversionCommitInputSchema.safeParse({ ...input, mode: "accept_and_convert", acceptance_fields: { current_iteration_id: null, expected_iteration_revision: "1" } }).success).toBe(false);
  });
});

import fixtures from "./conversion-fixtures.json";
import { ConversionOptionsSchema, ConversionPreparationSchema, ConversionMaterialsPageSchema } from "./conversion-schema";
it("decodes the shared Go/TS fixtures and rejects missing capabilities or incomplete totals", () => {
  expect(ConversionOptionsSchema.safeParse(fixtures.options).success).toBe(true);
  expect(ConversionPreparationSchema.safeParse(fixtures.preparation).success).toBe(true);
  for (const page of fixtures.materials) expect(ConversionMaterialsPageSchema.safeParse(page).success).toBe(true);
  for (const result of [...fixtures.successes, fixtures.rejected, fixtures.incomplete, fixtures.absent]) expect(ConversionResultSchema.safeParse(result).success).toBe(true);
  expect(ConversionOptionsSchema.safeParse({ ...fixtures.options, conversion_version: undefined }).success).toBe(false);
  expect(ConversionOptionsSchema.safeParse({ ...fixtures.options, initiator: { ...fixtures.options.initiator, user_id: id } }).success).toBe(false);
  expect(ConversionPreparationSchema.safeParse({ ...fixtures.preparation, material_totals: { ...fixtures.preparation.material_totals, files: 35 }, prepared_files: 32 }).success).toBe(false);
  expect(ConversionPreparationSchema.safeParse({ ...fixtures.preparation, state: "preparing", confirmed_snapshot_token: "premature" }).success).toBe(false);
});
it("accepts complete multi-batch progress only after all files are ready", () => {
  const state = { ...fixtures.preparation, material_totals: { ...fixtures.preparation.material_totals, files: 35, file_bytes: 350 }, prepared_files: 32, pending_files: 3, state: "preparing", confirmed_snapshot_token: null };
  expect(ConversionPreparationSchema.safeParse(state).success).toBe(true);
  expect(ConversionPreparationSchema.safeParse({ ...state, state: "ready", confirmed_snapshot_token: "ready" }).success).toBe(false);
  expect(ConversionPreparationSchema.safeParse({ ...state, state: "ready", prepared_files: 35, pending_files: 0, confirmed_snapshot_token: "ready" }).success).toBe(true);
});

it("preserves a legal plugin-authored historical comment without granting creator authority", () => {
  const author = { type: "plugin", id, name: null, avatar_url: null };
  const page = {
    protocol_version: 1, actor_user_id: id, source_workspace_id: id, issue_id: id,
    snapshot_token: "whole-history", section: "comments", total: 1, next_cursor: null, complete: true,
    items: [{ id, revision: "1", author, content: "Original plugin result", type: "comment", parent_id: null,
      created_at: "2026-12-04T12:00:00Z", updated_at: "2026-12-04T12:00:00Z", attachment_ids: [] }],
  };
  expect(ConversionMaterialsPageSchema.parse(page)).toEqual(page);
  expect(ConversionOptionsSchema.safeParse({ ...fixtures.options, original_creator: author }).success).toBe(false);
});
