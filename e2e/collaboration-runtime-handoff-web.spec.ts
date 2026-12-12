import { randomUUID } from "node:crypto";
import pg from "pg";
import { expect, test } from "@playwright/test";
import type { CollaborationMemory } from "@multica/core/collaboration";
import { revealLoadedCollaborationThreads } from "./fixtures/collaboration-disclosures";
import { assertHumanHistory, readCommentPage, recoverLongComment, removeHistoryRecipient, seedRetainedHistory,
  type RetainedRunHandoff } from "./fixtures/collaboration-runtime-handoff";

test.use({ actionTimeout: 15_000, trace: "off", screenshot: "only-on-failure" });

test("Historical source API preserves a run's startup version after the human shared document changes", async ({ page }, info) => {
  test.setTimeout(120_000);
  test.skip(process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services");
  const fixture = await seedRetainedHistory();
  const database = new pg.Client(process.env.DATABASE_URL);
  await database.connect();
  let persisted: { memory_mode: string; memory_base_version: string };
  let written: CollaborationMemory;
  let live: RetainedRunHandoff;
  try {
    const seeded = await database.query("UPDATE collaboration_run SET memory_mode='supported',memory_base_version=0 WHERE id=$1", [fixture.runId]);
    expect(seeded.rowCount).toBe(1);
    written = await fixture.creator.client.requestJSON<CollaborationMemory>(`${fixture.root}/memory`, {
      method: "PUT", headers: { "Idempotency-Key": randomUUID() }, body: {
        expected_version: "0", content: "Latest decision written after the retained run started.",
      },
    });
    live = await fixture.recipient.client.requestJSON<RetainedRunHandoff>(fixture.handoffPath);
    const retained = await database.query<{ memory_mode: string; memory_base_version: string }>(
      "SELECT memory_mode,memory_base_version::text FROM collaboration_run WHERE id=$1", [fixture.runId]);
    expect(retained.rowCount).toBe(1);
    persisted = retained.rows[0]!;
  } finally { await database.end(); }
  expect(persisted).toEqual({ memory_mode: "supported", memory_base_version: "0" });
  expect(written.version).toBe("1");
  expect(live).toMatchObject({ mode: "live", memory: { base_version: "0", version: "1", availability: "available" } });
  await fixture.recipient.authenticateWeb(page);
  await page.goto(fixture.path);
  await assertHumanHistory(page, fixture);
  await info.attach("historical-source-version", { contentType: "application/json", body: JSON.stringify({
    issue_id: fixture.issueId, run_id: fixture.runId, persisted, latest_memory_written: written.version, live_memory: live.memory,
    history_origin: "seeded settled run; real source API and production human UI; no provider execution",
  }, null, 2) });
});

test("Web human discussion preserves pagination, full text and historical source ACLs", async ({ page }, info) => {
  test.setTimeout(180_000);
  test.skip(process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services");
  const fixture = await seedRetainedHistory({ olderComments: 54 });
  const errors: string[] = [];
  const runtimeRequests: string[] = [];
  const recordUIRequests: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/collaboration/runtime/")) runtimeRequests.push(path);
    if (path.startsWith(`${fixture.root}/runs/`)) recordUIRequests.push(path);
  });
  await fixture.recipient.authenticateWeb(page);
  await page.goto(fixture.path);
  await assertHumanHistory(page, fixture);

  const first = await readCommentPage(fixture);
  expect(first).toMatchObject({ total: 55, returned: 1, truncated: true });
  expect(first.items[0]).toMatchObject({ id: fixture.longCommentId, content: "", content_state: "omitted", trust: "data_only" });
  const { comments } = await recoverLongComment(page, fixture);
  await comments.getByRole("button", { name: "Load more", exact: true }).click();
  await expect(comments.getByRole("button", { name: "Show 10 earlier threads", exact: true })).toBeVisible();
  await revealLoadedCollaborationThreads(comments, 51);
  await expect(comments.getByText("Loaded 51 of 55 comments", { exact: true })).toBeVisible();
  await comments.getByRole("button", { name: "Load more", exact: true }).click();
  await revealLoadedCollaborationThreads(comments, 55);
  await expect(comments.getByRole("button", { name: "Load more", exact: true })).toHaveCount(0);
  await expect(comments.getByText(/^Loaded \d+ of \d+ comments$/)).toHaveCount(0);
  await expect(comments.locator("[data-comment-total]")).toHaveText("55");
  for (const id of [fixture.olderCommentIds[0]!, fixture.olderCommentIds.at(-1)!, fixture.longCommentId]) {
    await expect(page.locator(`[id="comment-${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator(`[id="comment-${fixture.longCommentId}"]`).getByText(fixture.longContent, { exact: true })).toBeVisible();

  const sourceRecordsPath = `${fixture.root}/runs/${fixture.priorRunId}/records`;
  const sourceRecords = await fixture.recipient.client.requestJSON(sourceRecordsPath);
  expect(sourceRecords).toMatchObject({ issue_id: fixture.issueId, run: { id: fixture.priorRunId },
    recording: { status: "not_recorded", inputs_recorded: true } });
  await info.attach("human-discussion", { body: await comments.screenshot({ animations: "disabled" }), contentType: "image/png" });

  await removeHistoryRecipient(fixture);
  await expect(page.getByText("You no longer have access to this issue.", { exact: true })).toBeVisible();
  await expect(page.getByText(fixture.longContent, { exact: true })).toHaveCount(0);
  const deniedPaths = [fixture.handoffPath, fixture.recordsPath, sourceRecordsPath, `${fixture.root}/comments/${fixture.longCommentId}`];
  const denied = await Promise.all(deniedPaths.map(async path => ({ path, status: (await fetch(`${fixture.apiUrl}${path}`,
    { headers: { Authorization: `Bearer ${fixture.recipient.client.getToken()!}` } })).status })));
  expect(denied.map(result => result.status)).toEqual([404, 404, 404, 404]);
  const retained = await fixture.creator.client.requestJSON<{ run_id: string }>(fixture.handoffPath);
  expect(retained.run_id).toBe(fixture.runId);
  expect(runtimeRequests).toEqual([]);
  expect(recordUIRequests).toEqual([]);
  expect(errors).toEqual([]);
  await info.attach("human-history-web-evidence", { contentType: "application/json", body: JSON.stringify({
    issue_id: fixture.issueId, run_id: fixture.runId, prior_run_id: fixture.priorRunId, historical_handoff: fixture.handoff,
    recording: fixture.records.recording, long_comment_id: fixture.longCommentId, long_comment_bytes: Buffer.byteLength(fixture.longContent),
    loaded_comments: 55, denied, source_still_readable: retained.run_id,
    runtime_requests: runtimeRequests, record_ui_requests: recordUIRequests, page_errors: errors,
    history_origin: "seeded retained events; ingestion verified separately in Go",
  }, null, 2) });
});
