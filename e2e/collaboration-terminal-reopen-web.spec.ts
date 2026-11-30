import { randomUUID } from "node:crypto";
import { test, expect, type BrowserContext } from "@playwright/test";
import { seedOfflineHandoff } from "./fixtures/collaboration-offline-handoff";
import { commentThroughUI, gapWorkflowObservations, lifecycleThroughUI, submitResultThroughUI } from "./fixtures/collaboration-human-workflow";
import { openActor, rawCall, readIssue, showIssue } from "./fixtures/collaboration-business-scenarios";
import { revealCollaborationDisclosure } from "./fixtures/collaboration-disclosures";

test.use({ actionTimeout: 15_000, screenshot: "only-on-failure", trace: "retain-on-failure" });

test("Web creator accepts and reopens a human task; discussion and delivery history survive without shared execution", async ({ browser }, info) => {
  test.setTimeout(180_000);
  test.skip(process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services");
  const fixture = await seedOfflineHandoff();
  const { creator, recipient: handler, apiUrl, issueId } = fixture;
  const root = `/api/collaboration/issues/${issueId}`;
  await creator.client.requestJSON(`${root}/handoffs`, { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
    ...gapWorkflowObservations(await readIssue(creator, issueId)), target_user_id: handler.id, purpose: "transfer", note: "Human responsibility" } });
  const contexts: BrowserContext[] = [], errors: string[] = [];
  try {
    const c = await openActor(browser, creator, contexts, errors), h = await openActor(browser, handler, contexts, errors);
    const issue = { id: issueId, title: fixture.title };
    await showIssue(h, info.project.use.baseURL!, issue);
    const submitted = await submitResultThroughUI(h, issueId, "Completed the requested work", "Checked the original requirements and retained discussion");
    await showIssue(c, info.project.use.baseURL!, issue);
    const completed = await lifecycleThroughUI(c, issueId, "complete", submitted.submissionId);
    const closed = await readIssue(creator, issueId);
    expect(closed).toMatchObject({ status_category: "done", delivery: { current: null, latest: { id: submitted.submissionId, decision: { kind: "accepted" } } } });
    const comment = await commentThroughUI(c, issueId, "Retained discussion after acceptance");
    const seen = await readIssue(creator, issueId);
    const retired = await rawCall(apiUrl, creator, `${root}/control`, "POST", { action: "resume", scope: "issue", targets: [], execution_view_version: 6,
      expected_lifecycle_epoch: seen.lifecycle_epoch, expected_participant_epoch: seen.write_context!.participant_epoch,
      expected_account_epoch: seen.write_context!.account_epoch, expected_control_version: seen.session!.control_version,
      expected_target_set_version: "1", expected_execution_epoch: "1" });
    expect(retired).toMatchObject({ status: 410, body: { code: "collaboration_ai_removed" } });
    await showIssue(h, info.project.use.baseURL!, issue);
    if (await h.getByRole("button", { name: "More actions", exact: true }).isVisible()) await revealCollaborationDisclosure(h, "More actions");
    await expect(h.getByRole("button", { name: "Reopen issue", exact: true }).or(h.getByRole("menuitem", { name: "Reopen issue", exact: true }))).toHaveCount(0);
    expect((await rawCall(apiUrl, handler, `${root}/status-options?action=reopen`)).status).toBe(403);
    const options = await creator.client.requestJSON<{ default_status: string; status_options_version: string }>(`${root}/status-options?action=reopen`);
    const refused = await rawCall(apiUrl, handler, `${root}/lifecycle`, "POST", { ...gapWorkflowObservations(await readIssue(handler, issueId)),
      action: "reopen", status: options.default_status, status_options_version: options.status_options_version });
    expect(refused).toMatchObject({ status: 403, body: { code: "forbidden" } });
    expect((await readIssue(creator, issueId)).lifecycle_epoch).toBe(closed.lifecycle_epoch);
    await showIssue(c, info.project.use.baseURL!, issue);
    const reopened = await lifecycleThroughUI(c, issueId, "reopen");
    const current = await readIssue(creator, issueId);
    expect(current.status).toBe(reopened.options.default_status);
    expect(current.handler.user_id).toBe(creator.id);
    expect(BigInt(current.lifecycle_epoch)).toBe(BigInt(closed.lifecycle_epoch) + 1n);
    expect(current.delivery?.latest).toEqual(closed.delivery?.latest);
    expect(current.capabilities).toMatchObject({ control_ai: false, submit_command: false });
    await expect(c.locator(`[id="comment-${comment.receipt.comment_id}"]`)).toContainText(comment.content);
    await expect(c.getByRole("region", { name: "Execution", exact: true })).toHaveCount(0);
    expect(await creator.client.countIssueDispatches(issueId)).toBe(0);
    expect(errors).toEqual([]);
    await info.attach("terminal-reopen-human-evidence", { contentType: "application/json", body: JSON.stringify({ issue_id: issueId,
      completed: completed.receipt, comment: comment.receipt, refused, reopened: reopened.receipt, retired_control: retired, ordinary_dispatch_count: 0 }) });
  } finally { await Promise.all(contexts.map(context => context.close())); }
});
