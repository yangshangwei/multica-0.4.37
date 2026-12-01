// @vitest-environment node
import { expect, it } from "vitest";
import { parseCollaborationIssue } from "./schema";
import { collaborationIssueFixture } from "./test-fixtures";
import { newCollaborationDeliveryForm, saveCollaborationDeliveryRecord, readCollaborationDeliveryRecords } from "./delivery-draft";
import { prepareCollaborationCreation } from "./creation";
import { readCollaborationPendingDrafts } from "./pending";
import { saveCollaborationDraft } from "./draft";

const id = collaborationIssueFixture.id;
const scope = { server: "https://human.example", userId: id, context: { kind: "creation" as const, sourceWorkspaceId: id } };
const values = new Map<string, string>();
const storage = { keys: () => [...values.keys()], getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
it("reads old servers without authorizing writes and ignores retired execution projections", () => {
  const old = parseCollaborationIssue({ ...collaborationIssueFixture, human_delivery_version: undefined, execution: { stale: true } });
  expect(old).not.toBeNull();
  expect(old?.capabilities.comment).toBe(false);
  expect(old?.capabilities.control_ai).toBe(false);
  const current = parseCollaborationIssue({ ...collaborationIssueFixture, human_delivery_version: 1, session: undefined, execution: { stale: true } });
  expect(current?.capabilities.comment).toBe(true);
  expect(current?.capabilities.control_ai).toBe(false);
});
it("creates new human drafts without a task AI mode", () => {
  const form = { ...newCollaborationDeliveryForm(scope, "creation"), title: "Human outcome" };
  expect(form).not.toHaveProperty("aiPolicy");
  expect(prepareCollaborationCreation(form, crypto.randomUUID()).input).not.toHaveProperty("ai_policy");
});
it("uses the explicit historical knowledge exclusion independently of the inert legacy mode", () => {
  for (const excluded of [false, true]) {
    expect(parseCollaborationIssue({ ...collaborationIssueFixture, ai_policy: "manual", legacy_knowledge_excluded: excluded })?.legacy_knowledge_excluded).toBe(excluded);
  }
  expect(parseCollaborationIssue({ ...collaborationIssueFixture, legacy_knowledge_excluded: undefined })?.legacy_knowledge_excluded).toBe(true);
  expect(parseCollaborationIssue({ ...collaborationIssueFixture, legacy_knowledge_excluded: "false" })).toBeNull();
});
it("migrates old manual drafts preserving text and the original knowledge exclusion", () => {
  values.clear();
  const form = { ...newCollaborationDeliveryForm(scope, "creation"), title: "Retained", content: "Body" };
  saveCollaborationDeliveryRecord(form, storage);
  const key = [...values.keys()][0]!;
  values.set(key, JSON.stringify({ ...form, aiPolicy: "manual" }));
  const restored = readCollaborationDeliveryRecords(scope, storage)[0]!;
  expect(restored).toMatchObject({ title: "Retained", content: "Body", legacyKnowledgeExcluded: true });
  expect(restored).not.toHaveProperty("aiPolicy");
  if (restored.kind !== "form") throw new Error("expected form");
  expect(prepareCollaborationCreation(restored, crypto.randomUUID()).input?.ai_policy).toBe("manual");
});
it("does not let retired execution intents lock human operations", () => {
  values.clear();
  const draftScope = { server: scope.server, userId: id, issueId: id };
  for (const domain of ["execution_control", "target_switch", "target_resource", "cancel_command"]) {
    saveCollaborationDraft({ scope: draftScope, requestId: crypto.randomUUID(), kind: "operation", createdAt: 1, payload: { domain } }, storage);
  }
  expect(readCollaborationPendingDrafts(draftScope, storage)).toMatchObject({ error: false, execution: [], actions: [] });
});

it("drops test subjects from mutable comments while preserving body and files", () => {
  values.clear();
  const commentScope = { ...scope, context: { kind: "issue" as const, issueId: id, sourceWorkspaceId: id } };
  const form = { ...newCollaborationDeliveryForm(commentScope, "comment"), content: "Existing input", selectedAttachmentIds: [id] };
  saveCollaborationDeliveryRecord(form, storage);
  const key = [...values.keys()][0]!;
  values.set(key, JSON.stringify({ ...form, testSubject: { candidate_id: id, candidate_version: "1", candidate_digest: "a".repeat(64) } }));
  expect(readCollaborationDeliveryRecords(commentScope, storage)[0]).toMatchObject({ content: "Existing input", selectedAttachmentIds: [id] });
  expect(readCollaborationDeliveryRecords(commentScope, storage)[0]).not.toHaveProperty("testSubject");
});
