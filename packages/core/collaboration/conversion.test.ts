// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StorageAdapter } from "../types/storage";
import { executeConversionOperation, prepareConversionOperation, readConversionOperation, readConversionScopeOperations, readConversionCheckpoint, matchesConversionResult, validateConversionMaterialPages, validateConversionPreparationPages, collaborationConversionOptions, conversionContentAccessDenied } from "./conversion";
import { ApiError } from "../api";
import type { ConversionResult } from "./conversion-schema";
const mocks = vi.hoisted(() => ({ options: vi.fn(), post: vi.fn(), result: vi.fn(), current: true }));
vi.mock("../api", async importOriginal => ({ ...await importOriginal<object>(), getApi: () => ({ getCollaborationConversionOptions: mocks.options, postCollaborationConversion: mocks.post, getCollaborationConversionResult: mocks.result }) }));
vi.mock("./access", async importOriginal => ({ ...await importOriginal<object>(), isCollaborationScopeCurrent: () => mocks.current }));
const actor = "11111111-1111-4111-8111-111111111111";
const source = "22222222-2222-4222-8222-222222222222";
const issue = "33333333-3333-4333-8333-333333333333";
const request = "44444444-4444-4444-8444-444444444444";
const preparation = "55555555-5555-4555-8555-555555555555";
const scope = { server: "https://server.test", apiScope: "session-A", userId: actor };
const identity = { protocol_version: 1 as const, actor_user_id: actor, source_workspace_id: source, issue_id: issue, request_id: request };
function storage(): StorageAdapter { const entries = new Map<string, string>(); return { getItem: k => entries.get(k) ?? null, setItem: (k, v) => { entries.set(k, v); }, removeItem: k => { entries.delete(k); }, keys: () => [...entries.keys()] }; }
function record() { return prepareConversionOperation(scope, source, issue, request, { kind: "preparation_create", input: { expected_issue_revision: "9007199254740993", snapshot_token: "frozen" } }); }
const success: ConversionResult = { ...identity, operation_kind: "preparation_create", outcome: "preparation_created", code: "preparation_created", preparation_id: preparation, preparation_revision: "1", preparation_state: "preparing" };
beforeEach(() => { vi.clearAllMocks(); mocks.current = true; mocks.options.mockResolvedValue({ actor_user_id: actor, eligible: true }); });
describe("durable conversion operations", () => {
  it("persists before send, keeps unknown on close/reopen, and recovers without POST", async () => {
    const store = storage(); const original = record(); const client = new QueryClient();
    mocks.post.mockRejectedValue(new Error("lost response"));
    await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toThrow("lost response");
    expect(readConversionOperation(scope, source, issue, store)).toEqual(original);
    await expect(executeConversionOperation(client, scope, record(), "send", store)).rejects.toThrow();
    mocks.result.mockResolvedValue({ ...identity, operation_kind: "preparation_create", code: "operation_incomplete" });
    expect(await executeConversionOperation(client, scope, original, "recover", store)).toMatchObject({ code: "operation_incomplete" });
    expect(mocks.post).toHaveBeenCalledTimes(1);
    mocks.result.mockResolvedValue(success);
    expect(await executeConversionOperation(client, scope, original, "recover", store)).toEqual(success);
    expect(readConversionOperation(scope, source, issue, store)).toBeNull();
    expect(readConversionCheckpoint(scope, source, issue, store)?.result).toEqual(success);
  });
  it("keeps A's identity while B is active, and fences late responses", async () => {
    const store = storage(); const original = record(); const client = new QueryClient();
    mocks.post.mockImplementation(async () => { mocks.current = false; return success; });
    await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toMatchObject({ name: "AbortError" });
    expect(readConversionOperation({ ...scope, server: "https://other.test" }, source, issue, store)).toBeNull();
    expect(readConversionOperation({ ...scope, userId: preparation }, source, issue, store)).toBeNull();
    expect(readConversionOperation(scope, source, issue, store)).toEqual(original);
    expect(readConversionScopeOperations({ ...scope, server: "https://other.test" }, store)).toEqual([]);
    expect(readConversionScopeOperations({ ...scope, userId: preparation }, store)).toEqual([]);
    expect(readConversionScopeOperations(scope, store)).toEqual([original]);
    mocks.current = true; mocks.result.mockResolvedValue(success);
    await executeConversionOperation(client, { ...scope, apiScope: "session-A-return" }, original, "recover", store);
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(readConversionScopeOperations(scope, store)).toEqual([]);
  });
  it("does not send if storage cannot preserve intent", async () => {
    const store = storage(); store.setItem = () => { throw new Error("quota"); };
    await expect(executeConversionOperation(new QueryClient(), scope, record(), "send", store)).rejects.toThrow("preserved");
    expect(mocks.post).not.toHaveBeenCalled();
  });
  it("absent is query-only until explicit continuation with the exact frozen payload", async () => {
    const client = new QueryClient(); const store = storage(); const original = record();
    mocks.post.mockRejectedValueOnce(new Error("offline"));
    await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toThrow();
    mocks.result.mockResolvedValue({ ...identity, code: "operation_not_found" });
    await executeConversionOperation(client, scope, original, "recover", store);
    expect(mocks.post).toHaveBeenCalledTimes(1);
    mocks.post.mockResolvedValue(success);
    await executeConversionOperation(client, scope, original, "continue", store);
    expect(mocks.post).toHaveBeenLastCalledWith(source, issue, request, original.request);
  });
  it("checks kind, preparation and actor before retiring any response", async () => {
    const original = record(); const store = storage(); mocks.post.mockResolvedValue({ ...success, actor_user_id: preparation });
    await expect(executeConversionOperation(new QueryClient(), scope, original, "send", store)).rejects.toThrow();
    expect(readConversionOperation(scope, source, issue, store)).toEqual(original);
    expect(matchesConversionResult(original, { ...success, operation_kind: "preparation_advance", outcome: "preparation_advanced", code: "preparation_advanced" })).toBe(false);
  });
  it("settles only durable rejected, retains no task materials in the checkpoint", async () => {
    const original = record(); const store = storage();
    const refused = { ...identity, operation_kind: "preparation_create", outcome: "rejected", code: "revision_conflict", field_errors: [] };
    mocks.post.mockResolvedValue(refused);
    expect(await executeConversionOperation(new QueryClient(), scope, original, "send", store)).toEqual(refused);
    expect(readConversionOperation(scope, source, issue, store)).toBeNull();
    expect(JSON.stringify(readConversionCheckpoint(scope, source, issue, store))).not.toContain("description");
  });
});
describe("material page chains", () => {
  const base = { protocol_version: 1 as const, actor_user_id: actor, source_workspace_id: source, issue_id: issue, snapshot_token: "same", section: "child_summaries" as const, total: 2, complete: false, next_cursor: "page2", items: [{ id: actor, identifier: "A-1", title: "first", can_open: false as const }] };
  it("requires the final full count and unique identities under one snapshot", () => {
    expect(validateConversionMaterialPages([base])).toBe(true);
    expect(validateConversionMaterialPages([{ ...base, complete: true, next_cursor: null }])).toBe(false);
    expect(validateConversionMaterialPages([base, { ...base, complete: true, next_cursor: null }])).toBe(false);
    const end = { ...base, items: [{ ...base.items[0]!, id: issue }], complete: true, next_cursor: null };
    expect(validateConversionMaterialPages([base, end])).toBe(true);
    expect(validateConversionMaterialPages([base, { ...end, snapshot_token: "changed" }])).toBe(false);
  });
  it("rejects a repeated cursor even when the server returns no duplicate items", () => {
    expect(validateConversionMaterialPages([base, { ...base, items: [], next_cursor: "page3" }, { ...base, items: [] }])).toBe(false);
    const preparationPage = { protocol_version: 1 as const, actor_user_id: actor, source_workspace_id: source, issue_id: issue,
      preparation_id: preparation, preparation_revision: "1", total: 35, items: [], complete: false, next_cursor: "page2" };
    expect(validateConversionPreparationPages([preparationPage, { ...preparationPage, next_cursor: "page3" }, preparationPage])).toBe(false);
  });
});

it.each(["preparation_advance", "preparation_cancel"] as const)("recovers lost %s without mutating the original target", async kind => {
  const original = prepareConversionOperation(scope, source, issue, request, { kind, preparationId: preparation, input: { expected_preparation_revision: "3" } });
  const store = storage(); const client = new QueryClient();
  mocks.post.mockRejectedValueOnce(new Error("lost"));
  await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toThrow();
  mocks.result.mockResolvedValue({ ...identity, operation_kind: kind, preparation_id: issue, code: "operation_incomplete" });
  await expect(executeConversionOperation(client, scope, original, "recover", store)).rejects.toThrow();
  expect(readConversionOperation(scope, source, issue, store)).toEqual(original);
  const outcome = kind === "preparation_advance" ? "preparation_advanced" : "preparation_cancelled";
  mocks.result.mockResolvedValue({ ...identity, operation_kind: kind, preparation_id: preparation, outcome, code: outcome, preparation_revision: "4", preparation_state: kind === "preparation_cancel" ? "cancelled" : "ready" });
  await executeConversionOperation(client, scope, original, "recover", store);
  expect(mocks.post).toHaveBeenCalledTimes(1);
  expect(readConversionOperation(scope, source, issue, store)).toBeNull();
});
it("cannot bypass an unknown commit by preparing, advancing or cancelling", async () => {
  const store = storage(); const client = new QueryClient();
  const original = prepareConversionOperation(scope, source, issue, request, { kind: "conversion_commit", preparationId: preparation, input: { protocol_version: 1, mode: "convert", expected_issue_revision: "3", preparation_id: preparation, expected_preparation_revision: "1", confirmed_snapshot_token: "ready", share_scope: "whole_task", sharing_confirmed: true, handler_user_id: actor } });
  mocks.post.mockRejectedValue(new Error("lost"));
  await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toThrow();
  for (const kind of ["preparation_advance", "preparation_cancel"] as const) {
    const other = prepareConversionOperation(scope, source, issue, preparation, { kind, preparationId: preparation, input: { expected_preparation_revision: "1" } });
    await expect(executeConversionOperation(client, scope, other, "send", store)).rejects.toThrow();
  }
  expect(mocks.post).toHaveBeenCalledTimes(1);
  mocks.result.mockResolvedValue({ ...identity, code: "operation_not_found" });
  mocks.options.mockResolvedValue({ actor_user_id: actor, eligible: false });
  await executeConversionOperation(client, scope, original, "recover", store);
  await expect(executeConversionOperation(client, scope, original, "continue", store)).rejects.toThrow();
  expect(mocks.post).toHaveBeenCalledTimes(1);
});
it("does not resend when an absent observation becomes a final receipt before explicit continuation", async () => {
  const original = record(); const store = storage(); const client = new QueryClient(); mocks.post.mockRejectedValue(new Error("lost"));
  await expect(executeConversionOperation(client, scope, original, "send", store)).rejects.toThrow();
  mocks.result.mockResolvedValue(success);
  await executeConversionOperation(client, scope, original, "continue", store);
  expect(mocks.post).toHaveBeenCalledTimes(1);
});
it("retains the original key when final-checkpoint storage fails", async () => {
  const store = storage(); const save = store.setItem;
  store.setItem = (key, value) => { if (key.endsWith(":settled")) throw new Error("full"); save(key, value); };
  mocks.post.mockResolvedValue(success);
  await expect(executeConversionOperation(new QueryClient(), scope, record(), "send", store)).rejects.toThrow();
  expect(readConversionOperation(scope, source, issue, store)?.requestId).toBe(request);
});

it("distinguishes confirmed content loss from transient reads and restores only after current options", async () => {
  const client = new QueryClient();
  const options = collaborationConversionOptions(client, scope, source, issue);
  mocks.options.mockRejectedValueOnce(new ApiError("Unavailable", 503, "Unavailable"));
  await expect(client.fetchQuery(options)).rejects.toThrow();
  expect(conversionContentAccessDenied(client, scope, source, issue)).toBe(false);
  mocks.options.mockRejectedValueOnce(new ApiError("Denied", 403, "Forbidden"));
  await expect(client.fetchQuery(options)).rejects.toThrow();
  expect(conversionContentAccessDenied(client, scope, source, issue)).toBe(true);
  mocks.options.mockRejectedValueOnce(new ApiError("Unavailable", 503, "Unavailable"));
  await expect(client.fetchQuery(options)).rejects.toThrow();
  expect(conversionContentAccessDenied(client, scope, source, issue)).toBe(true);
  await client.fetchQuery(options);
  expect(conversionContentAccessDenied(client, scope, source, issue)).toBe(false);
});
