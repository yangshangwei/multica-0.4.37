// @vitest-environment node
import { withHumanDeliveryContract } from "./test-server";
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiClient, setApiInstance } from "../api";
import { collaborationIssueAccessDenied, collaborationKeys, collaborationScope } from "./access";
import { parseCollaborationMentionTargets } from "./content-schema";
import { readCollaborationDrafts, saveCollaborationDraft } from "./draft";
import { collaborationMentionMarkdown, executeCollaborationComment, parseCollaborationCommentDraft, prepareCollaborationComment } from "./comment";
import { newCollaborationDeliveryForm, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord } from "./delivery-draft";
import { collaborationIssueFixture } from "./test-fixtures";
import { parseCollaborationIssue } from "./schema";
const humanIssue = parseCollaborationIssue({ ...collaborationIssueFixture, write_context: { participant_epoch: "2", account_epoch: "3" } })!;

const actor = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const key = "00000000-0000-4000-8000-000000000003";
vi.mock("../auth", () => ({ useAuthStore: { getState: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) } }));
const values = new Map<string, string>();
const storage = { keys: () => [...values.keys()], getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
const client = new QueryClient();
afterEach(() => { client.clear(); values.clear(); vi.unstubAllGlobals(); });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const receipt = { status: 201, code: "comment_created", protocol_version: 2, issue_id: actor, comment_id: other, comment_revision: "1", event_id: key, event_seq: "1", targets: [] };

it("freezes human authority without execution intent", () => {
  setApiInstance(new ApiClient("https://server.example"));
  const draft = prepareCollaborationComment(collaborationScope(actor), humanIssue, key, "Original comment");
  expect(parseCollaborationCommentDraft(draft)).not.toHaveProperty("execution_view_version");
  expect(parseCollaborationCommentDraft(draft).target_versions).toEqual([]);
  expect(parseCollaborationCommentDraft(draft)).not.toHaveProperty("information_request_id");
});

it("retains a request binding through an unknown send and original-key recovery", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const deliveryScope = { ...scope, context: { kind: "issue" as const, issueId: actor, sourceWorkspaceId: other } };
  const requestId = "00000000-0000-4000-8000-000000000010";
  const first = { ...newCollaborationDeliveryForm(deliveryScope, "comment", { informationRequestId: requestId }), content: "Six digits" };
  const ordinary = { ...newCollaborationDeliveryForm(deliveryScope, "comment"), content: "Other discussion" };
  saveCollaborationDeliveryRecord(first, storage);
  saveCollaborationDeliveryRecord(ordinary, storage);
  const draft = prepareCollaborationComment(scope, humanIssue, key, first.content,
    { draftId: first.draftId, attachmentIds: [], informationRequestId: first.informationRequestId });
  const fetcher = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(json({ ...receipt, information_request_id: requestId }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();
  const stored = readCollaborationDrafts(draft.scope, storage)[0]!;
  expect(parseCollaborationCommentDraft(stored)).toMatchObject({ information_request_id: requestId, parent_id: null, content: "Six digits" });
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toMatchObject({ information_request_id: requestId });
  await executeCollaborationComment(client, scope, stored, true, storage);
  expect(fetcher.mock.calls[1]?.[0]).toContain(`/comments/operations/${key}`);
  expect(fetcher.mock.calls[1]?.[1].method ?? "GET").toBe("GET");
  expect(readCollaborationDeliveryRecords(scope, storage)).toEqual([ordinary]);
});

it.each(["", "not-a-uuid", "00000000-0000-0000-0000-000000000000"])("refuses malformed information binding %s before transport", (informationRequestId) => {
  setApiInstance(new ApiClient("https://server.example"));
  expect(() => prepareCollaborationComment(collaborationScope(actor), humanIssue, key, "Reply", { attachmentIds: [], informationRequestId })).toThrow();
});

it.each([undefined, null, key])("does not retire a bound reply without its exact receipt association (%s)", async (receivedBinding) => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const draft = prepareCollaborationComment(scope, humanIssue, key, "Bound reply", { attachmentIds: [], informationRequestId: other });
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValueOnce(json({ ...receipt, information_request_id: receivedBinding }))
    .mockResolvedValueOnce(json({ ...receipt, information_request_id: other }))));
  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([draft]);
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).resolves.toMatchObject({ information_request_id: other });
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([]);
});

it("sends an authorized source member's human comment without inventing participant epochs", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const sourceIssue = { ...humanIssue, write_context: null };
  const draft = prepareCollaborationComment(scope, sourceIssue, key, "Source member discussion");
  const fetcher = vi.fn().mockResolvedValue(json(receipt));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));

  await expect(executeCollaborationComment(client, scope, draft, false, storage)).resolves.toEqual(receipt);

  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toMatchObject({
    content: "Source member discussion", expected_lifecycle_epoch: sourceIssue.lifecycle_epoch,
    expected_participant_epoch: null, expected_account_epoch: null, target_versions: [], suppressed_target_ids: [],
  });
  expect(() => prepareCollaborationComment(scope, { ...sourceIssue, capabilities: { ...sourceIssue.capabilities, comment: false } }, key, "Denied")).toThrow();
  expect(() => prepareCollaborationComment(scope, { ...sourceIssue, human_delivery_version: undefined }, key, "Old server")).toThrow();
});

it("restricts mention insertion to the issue projection and escapes authored labels", () => {
  const source = parseCollaborationMentionTargets({ protocol_version: 2, issue_id: actor, participants: [{ user_id: actor, name: "Name", avatar_url: "", external: true }], can_submit_commands: false, targets: [] })!;
  expect(collaborationMentionMarkdown("member", actor, "Name](bad)", source)).toBe(`[@Name (bad)](mention://member/${actor})`);
  expect(() => collaborationMentionMarkdown("member", other, "Outside", source)).toThrow();
});

it.each(["All participants", "本任务全体人员"])("inserts canonical @all from the issue projection regardless of the label (%s) or AI authority", (name) => {
  const source = parseCollaborationMentionTargets({ protocol_version: 2, issue_id: actor, participants: [{ user_id: actor, name: "Name", avatar_url: "", external: true }], can_submit_commands: false, targets: [] })!;
  expect(collaborationMentionMarkdown("all", "all", name, source)).toBe("[@all](mention://all/all)");
});

it.each(["", "ALL", actor, "all/all"])("rejects a noncanonical @all identity (%s)", (id) => {
  const source = parseCollaborationMentionTargets({ protocol_version: 2, issue_id: actor, participants: [], can_submit_commands: false, targets: [] })!;
  expect(() => collaborationMentionMarkdown("all", id, "All participants", source)).toThrow();
});

it.each(["member"] as const)("does not treat all as a %s identity", (kind) => {
  const source = parseCollaborationMentionTargets({ protocol_version: 2, issue_id: actor, participants: [{ user_id: actor, name: "Name", avatar_url: "", external: true }], can_submit_commands: false, targets: [] })!;
  expect(() => collaborationMentionMarkdown(kind, "all", "All participants", source)).toThrow();
});

it("saves immutable human authority before comment send and recovers by GET without reposting", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const observedIssue = { ...humanIssue, lifecycle_epoch: "9007199254740993" };
  const draft = prepareCollaborationComment(scope, observedIssue, key, "Original comment");
  const fetch = vi.fn().mockImplementationOnce(async () => { expect(readCollaborationDrafts(draft.scope, storage)).toEqual([draft]); throw new TypeError("offline"); }).mockResolvedValueOnce(json(receipt));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();
  observedIssue.lifecycle_epoch = "1";
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).resolves.toEqual(receipt);
  expect(fetch.mock.calls[0]?.[1].method).toBe("POST");
  expect(fetch.mock.calls[1]?.[0]).toContain(`/comments/operations/${key}`);
  expect(fetch.mock.calls[1]?.[1].method ?? "GET").toBe("GET");
  expect(JSON.parse(fetch.mock.calls[0]?.[1].body).expected_lifecycle_epoch).toBe("9007199254740993");
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([]);
});

it("makes malformed or wrong-issue comment recovery unavailable", async () => {
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValueOnce(json({ ...receipt, issue_id: other })).mockResolvedValueOnce(json({ ...receipt, comment_revision: 1 }))));
  const api = new ApiClient("https://server.example");
  await expect(api.getCollaborationCommentOperation(actor, key)).resolves.toBeNull();
  await expect(api.getCollaborationCommentOperation(actor, key)).resolves.toBeNull();
});

it("keeps an attachment comment pending until its receipt confirms the original file selection", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const draft = prepareCollaborationComment(scope, humanIssue, key, "Deliver this file", { draftId: other, attachmentIds: [other] });
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValueOnce(json(receipt)).mockResolvedValueOnce(json({ ...receipt, attachment_ids: [key] }))
    .mockResolvedValueOnce(json({ ...receipt, attachment_ids: [other] }))));
  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).rejects.toThrow();
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([draft]);
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).resolves.toMatchObject({ attachment_ids: [other] });
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([]);
});

it("keeps the original comment after a missing operation without revoking issue access", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const draft = prepareCollaborationComment(scope, humanIssue, key, "Not yet confirmed");
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(new Response(JSON.stringify({ code: "not_found" }), { status: 404 }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).rejects.toThrow();
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([draft]);
  expect(collaborationIssueAccessDenied(client, scope, actor)).toBe(false);
  expect(fetch.mock.calls).toHaveLength(2);
});

it.each([{ attachmentIds: [] }, { attachmentIds: [other] }])("retires only the submitted comment bundle after confirmed delivery ($attachmentIds)", async ({ attachmentIds }) => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const deliveryScope = { ...scope, context: { kind: "issue" as const, issueId: actor, sourceWorkspaceId: other } };
  const form = { ...newCollaborationDeliveryForm(deliveryScope, "comment"), content: "Saved comment", selectedAttachmentIds: attachmentIds };
  const otherForm = newCollaborationDeliveryForm(deliveryScope, "attachment");
  saveCollaborationDeliveryRecord(form, storage);
  saveCollaborationDeliveryRecord(otherForm, storage);
  const draft = prepareCollaborationComment(scope, humanIssue, key, form.content, { draftId: form.draftId, attachmentIds });
  vi.stubGlobal("fetch", withHumanDeliveryContract(vi.fn().mockResolvedValue(json({ ...receipt, attachment_ids: attachmentIds }))));

  await executeCollaborationComment(client, scope, draft, false, storage);

  expect(readCollaborationDeliveryRecords(scope, storage)).toEqual([otherForm]);
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([]);
});

it("clears the protected issue when comment recovery receives a fresh denial", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const draft = prepareCollaborationComment(scope, humanIssue, key, "Private pending comment");
  const queryKey = collaborationKeys.issue(scope, actor);
  client.setQueryData(queryKey, { description: "Private cached content" });
  const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ code: "forbidden" }), { status: 403 }));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetch));
  await expect(executeCollaborationComment(client, scope, draft, true, storage)).rejects.toMatchObject({ status: 403 });
  expect(client.getQueryData(queryKey)).toBeUndefined();
  expect(collaborationIssueAccessDenied(client, scope, actor)).toBe(true);
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual([]);
  expect(fetch.mock.calls.map(([, init]) => init.method ?? "GET")).toEqual(["GET"]);
});

it.each([false, true])("rechecks issue access when a bound question is missing (issue denied: %s)", async denied => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const draft = prepareCollaborationComment(scope, humanIssue, key, "Keep my answer", { attachmentIds: [], informationRequestId: other });
  const queryKey = collaborationKeys.issue(scope, actor);
  client.setQueryData(queryKey, humanIssue);
  const fetcher = vi.fn().mockResolvedValueOnce(json({ code: "information_request_not_found" }, 404))
    .mockResolvedValueOnce(denied ? json({ code: "forbidden" }, 403) : json(humanIssue));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));

  await expect(executeCollaborationComment(client, scope, draft, false, storage)).rejects.toThrow();

  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1]?.[0]).toContain(`/collaboration/issues/${actor}`);
  expect(fetcher.mock.calls[1]?.[1].method ?? "GET").toBe("GET");
  expect(collaborationIssueAccessDenied(client, scope, actor)).toBe(denied);
  expect(readCollaborationDrafts(draft.scope, storage)).toEqual(denied ? [] : [draft]);
  expect(client.getQueryData(queryKey)).toEqual(denied ? undefined : humanIssue);
});


it("keeps unknown legacy mixed comments until an explicit unchanged retry is durably refused, preserving body and files", async () => {
  setApiInstance(new ApiClient("https://server.example"));
  const scope = collaborationScope(actor);
  const form = { ...newCollaborationDeliveryForm({ ...scope, context: { kind: "issue" as const, issueId: actor, sourceWorkspaceId: other } }, "comment"),
    content: "Original human content", selectedAttachmentIds: [other] };
  saveCollaborationDeliveryRecord(form, storage);
  const prepared = prepareCollaborationComment(scope, humanIssue, key, form.content, { draftId: form.draftId, attachmentIds: [other] });
  const legacy = { ...prepared, payload: { ...prepared.payload as object, input: { ...parseCollaborationCommentDraft(prepared),
    execution_view_version: 6, target_versions: [{ target_id: other, expected_target_epoch: "1", expected_config_version: "2" }],
    test_subject: { candidate_id: other, candidate_version: "1", candidate_digest: "a".repeat(64) } } } };
  saveCollaborationDraft(legacy, storage);
  const originalBytes = [...values.values()].find((raw) => raw.includes('"create_comment"'));
  const refusal = { protocol_version: 2, issue_id: actor, status: 410, code: "collaboration_ai_removed", targets: [], comment_id: null, event_id: null };
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ code: "operation_not_found" }), { status: 404 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ code: "collaboration_ai_removed" }), { status: 410 }))
    .mockResolvedValueOnce(json(refusal));
  vi.stubGlobal("fetch", withHumanDeliveryContract(fetcher));
  await expect(executeCollaborationComment(client, scope, legacy, true, storage)).rejects.toThrow();
  expect(fetcher.mock.calls.map(([, init]) => init.method ?? "GET")).toEqual(["GET"]);
  expect([...values.values()]).toContain(originalBytes);
  expect(readCollaborationDrafts(legacy.scope, storage)).toEqual([legacy]);
  await expect(executeCollaborationComment(client, scope, legacy, false, storage)).resolves.toEqual(refusal);
  expect(fetcher.mock.calls.map(([, init]) => init.method ?? "GET")).toEqual(["GET", "POST", "GET"]);
  expect(JSON.parse(fetcher.mock.calls[1]?.[1].body)).toEqual(legacy.payload.input);
  expect(fetcher.mock.calls[1]?.[1].headers["Idempotency-Key"]).toBe(key);
  expect(readCollaborationDrafts(legacy.scope, storage)).toEqual([]);
  expect(readCollaborationDeliveryRecords(scope, storage)).toEqual([form]);
});
