import { randomUUID } from "node:crypto";
import { test, expect, type BrowserContext } from "@playwright/test";
import type { CollaborationParticipants, CollaborationIssue } from "@multica/core/collaboration";
import { revealCollaborationDisclosure } from "./fixtures/collaboration-disclosures";
import { passwordActor, seedOfflineHandoff } from "./fixtures/collaboration-offline-handoff";
import { commentThroughUI, gapWorkflowObservations, inviteThroughUI, leaveThroughUI } from "./fixtures/collaboration-human-workflow";
import { openActor, rawCall, readIssue, showIssue, workbench } from "./fixtures/collaboration-business-scenarios";

test.use({ actionTimeout: 15_000, screenshot: "only-on-failure", trace: "retain-on-failure" });

test("Web creator and handler cannot leave; participant departure revokes access and rejoining preserves discussion", async ({ browser }, info) => {
  test.setTimeout(180_000);
  test.skip(process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services");
  const fixture = await seedOfflineHandoff();
  const { creator, recipient: handler, apiUrl, issueId } = fixture;
  const participant = await passwordActor(apiUrl, `leave${randomUUID().replaceAll("-", "").slice(0, 12)}`, "Leaving participant");
  const root = `/api/collaboration/issues/${issueId}`;
  await creator.client.requestJSON(`${root}/handoffs`, { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
    ...gapWorkflowObservations(await readIssue(creator, issueId)), target_user_id: handler.id, purpose: "transfer", note: "Human responsibility" } });
  await creator.client.requestJSON(`${root}/participants`, { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
    ...gapWorkflowObservations(await readIssue(creator, issueId)), target_user_id: participant.id } });
  const peer = await creator.client.requestJSON<CollaborationIssue>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
    source_workspace_id: fixture.workspace.id, handler_user_id: participant.id, title: `Other responsibility ${randomUUID().slice(0, 8)}`, attachment_ids: [] } });
  const contexts: BrowserContext[] = [], errors: string[] = [];
  try {
    const c = await openActor(browser, creator, contexts, errors), h = await openActor(browser, handler, contexts, errors), p = await openActor(browser, participant, contexts, errors);
    const issue = { id: issueId, title: fixture.title };
    for (const page of [c, h, p]) await showIssue(page, info.project.use.baseURL!, issue);
    const before = await readIssue(creator, issueId);
    const participants = await creator.client.requestJSON<CollaborationParticipants>(`${root}/participants`);
    const refusals = [];
    for (const [actor, page, code] of [[creator, c, "creator_cannot_leave"], [handler, h, "handler_must_transfer"]] as const) {
      await revealCollaborationDisclosure(page, "More actions");
      await expect(page.getByRole("menuitem", { name: "Leave issue", exact: true })).toHaveCount(0);
      await page.keyboard.press("Escape");
      const seen = await readIssue(actor, issueId);
      expect(seen.capabilities.leave).toBe(false);
      const refusal = await rawCall(apiUrl, actor, `${root}/leave`, "POST", gapWorkflowObservations(seen));
      expect(refusal).toMatchObject({ status: 409, body: { code, status: 409 } });
      refusals.push(refusal);
    }
    expect((await readIssue(creator, issueId)).collaboration_revision).toBe(before.collaboration_revision);
    expect((await creator.client.requestJSON<CollaborationParticipants>(`${root}/participants`)).participants).toEqual(participants.participants);
    const note = await commentThroughUI(p, issueId, "My retained contribution before leaving");
    expect((await readIssue(participant, issueId)).capabilities).toMatchObject({ leave: true, control_ai: false, submit_command: false });
    const left = await leaveThroughUI(p, issueId);
    expect(left.receipt.code).toBe("participant_left");
    await expect(p.getByText("You no longer have access to this issue.", { exact: true })).toBeVisible();
    expect(await workbench(participant, "participating")).toEqual([peer.id]);
    expect((await rawCall(apiUrl, participant, root)).status).toBe(404);
    expect((await rawCall(apiUrl, participant, `${root}/comments/${note.receipt.comment_id}`)).status).toBe(404);
    expect(await participant.client.requestJSON(`${root}/operations/${left.requestId}`)).toMatchObject({ code: "participant_left" });
    expect((await readIssue(participant, peer.id)).handler.user_id).toBe(participant.id);
    await showIssue(c, info.project.use.baseURL!, issue);
    const reinvited = await inviteThroughUI(c, issueId, participant);
    await showIssue(p, info.project.use.baseURL!, issue);
    await expect(p.locator(`[id="comment-${note.receipt.comment_id}"]`)).toContainText(note.content);
    expect((await readIssue(participant, issueId)).capabilities).toMatchObject({ leave: true, control_ai: false, submit_command: false });
    expect(await creator.client.countIssueDispatches(issueId)).toBe(0);
    expect(errors).toEqual([]);
    await info.attach("leave-human-evidence", { contentType: "application/json", body: JSON.stringify({ issue_id: issueId, peer_issue_id: peer.id,
      comment_id: note.receipt.comment_id, refusals, left: left.receipt, reinvited: reinvited.receipt, ordinary_dispatch_count: 0 }) });
  } finally { await Promise.all(contexts.map(context => context.close())); }
});
