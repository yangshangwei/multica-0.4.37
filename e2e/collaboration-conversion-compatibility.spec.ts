import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { TestApiClient } from "./fixtures";
import { ConversionOptionsSchema, ConversionPreparationSchema, ConversionResultSchema } from "../packages/core/collaboration/conversion-schema";

const oldAPI = process.env.DISPATCH_COMPAT_OLD_API;
const oldWeb = process.env.DISPATCH_COMPAT_OLD_WEB;
const newWeb = process.env.DISPATCH_COMPAT_NEW_WEB;
test.skip(!oldAPI || !oldWeb || !newWeb, "Requires pinned task-owned compatibility environments");
test.setTimeout(120_000);

async function fixture(direction: "old" | "new") {
  const expected = direction === "old" ? "multica_dispatch_compat_old_20261204_r01" : "multica_dispatch_20261204_web_r01";
  expect(process.env.TASK_DATABASE_NAME).toBe(expected);
  expect(process.env.NEXT_PUBLIC_API_URL).toBe(direction === "old" ? oldAPI : "http://127.0.0.1:18371");
  const db = new pg.Client(process.env.DATABASE_URL);
  await db.connect();
  expect((await db.query("SELECT current_database() AS name")).rows[0].name).toBe(expected);
  const api = new TestApiClient();
  const username = `compat_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const password = `Compat-${randomUUID()}-9a!`;
  try {
    const actor = await api.registerPassword(username, password, "Compatibility reviewer");
    await api.requestJSON("/api/me/onboarding", { method: "PATCH", body: { questionnaire: { source: ["friends_colleagues"] } } });
    await api.requestJSON("/api/me/onboarding/complete", { method: "POST" });
    const workspace = await api.ensureWorkspace("Compatibility source", `compat-${randomUUID().slice(0, 12)}`);
    api.setWorkspaceSlug(""); api.setWorkspaceId(workspace.id);
    await db.query("UPDATE collaboration_execution_gate SET creation_enabled=true");
    return { api, db, actor, username, password, workspace };
  } catch (error) { await db.end(); throw error; }
}

async function login(page: Page, apiURL: string, username: string, password: string) {
  const response = await page.request.post(`${apiURL}/auth/login`, { data: { username, password } });
  expect(response.status()).toBe(200);
  expect((await page.context().cookies(apiURL)).some(cookie => cookie.name === "multica_auth" && cookie.httpOnly)).toBe(true);
  await page.addInitScript(() => { localStorage.setItem("multica-locale", "en"); localStorage.setItem("multica:chat:isOpen", "false"); });
}

test("new-client-old-server keeps ordinary editing and triage acceptance with conversion unavailable", async ({ page }, info) => {
  const f = await fixture("old");
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    const issue = await f.api.createIssue("Ordinary old-server task", { description: "Retained old-server description", status: "todo" });
    await login(page, oldAPI!, f.username, f.password);
    await page.goto(`${newWeb}/${f.workspace.slug}/issues/${issue.id}`);
    await page.getByRole("button", { name: "Ordinary old-server task", exact: true }).click();
    const title = page.getByRole("textbox", { name: "Issue title", exact: true });
    await title.fill("Ordinary old-server task edited");
    await title.press("Tab");
    await expect.poll(async () => (await f.api.requestJSON<{ title: string }>(`/api/issues/${issue.id}`)).title).toBe("Ordinary old-server task edited");
    await page.getByRole("button", { name: /Issue actions|More actions|Task actions/i }).first().click();
    await page.getByRole("menuitem", { name: "Convert and dispatch", exact: true }).click();
    const conversion = page.getByRole("dialog", { name: "Dispatch as collaboration", exact: true });
    await expect(conversion.getByText("Conversion is unavailable. Ordinary task actions remain available.")).toBeVisible();
    await expect(conversion.getByRole("button", { name: "Confirm and dispatch" })).toHaveCount(0);
    await expect(conversion.getByRole("button", { name: "Prepare shared materials" })).toHaveCount(0);
    await conversion.getByRole("button", { name: "Close", exact: true }).click();
    const pending = await f.api.requestJSON<{ issue: { id: string } }>("/api/triage/items", { method: "POST", body: { request_id: randomUUID(), title: "Old-server intake remains usable" } });
    await page.goto(`${newWeb}/${f.workspace.slug}/triage`);
    await page.getByRole("button").filter({ hasText: "Old-server intake remains usable" }).first().click();
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    const accept = page.getByRole("dialog");
    await expect(accept.getByText("These fields are saved together with acceptance. Accept does not start an agent.")).toBeVisible();
    await accept.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(accept).toBeHidden();
    expect(await f.api.requestJSON(`/api/triage/items/${pending.issue.id}`)).toMatchObject({ issue: { admission_status: "accepted" } });
    expect(await f.api.countIssueDispatches(pending.issue.id)).toBe(0);
    await page.screenshot({ path: info.outputPath("new-client-old-server-triage.png"), fullPage: true });
    expect(errors).toEqual([]);
  } finally { await f.db.end(); }
});

test("old-client-new-server opens converted original links and preserves legacy creation receipts", async ({ page }, info) => {
  const f = await fixture("new");
  const apiURL = process.env.NEXT_PUBLIC_API_URL!;
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    const issue = await f.api.createIssue("Converted original link on old client", { description: "Shared original requirements", status: "todo" });
    const prefix = `/api/issues/${issue.id}/collaboration-conversion`;
    const options = ConversionOptionsSchema.parse(await f.api.requestJSON(`${prefix}/options`));
    const preparationResult = ConversionResultSchema.parse(await f.api.requestJSON(`${prefix}/preparations`, { method: "POST", headers: { "Idempotency-Key": randomUUID() },
      body: { expected_issue_revision: options.expected_issue_revision, snapshot_token: options.snapshot_token } }));
    if (!("preparation_id" in preparationResult)) throw new Error("Preparation missing");
    const preparation = ConversionPreparationSchema.parse(await f.api.requestJSON(`${prefix}/preparations/${preparationResult.preparation_id}`));
    const requestId = randomUUID();
    const receipt = ConversionResultSchema.parse(await f.api.requestJSON(prefix, { method: "POST", headers: { "Idempotency-Key": requestId }, body: {
      protocol_version: 1, mode: "convert", expected_issue_revision: options.expected_issue_revision,
      preparation_id: preparation.preparation_id, expected_preparation_revision: preparation.preparation_revision,
      confirmed_snapshot_token: preparation.confirmed_snapshot_token, share_scope: "whole_task", sharing_confirmed: true, handler_user_id: f.actor.id,
    } }));
    expect(receipt).toMatchObject({ outcome: "converted", issue_id: issue.id });
    await login(page, apiURL, f.username, f.password);
    await page.goto(`${oldWeb}/${f.workspace.slug}/issues/${issue.id}`);
    await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
    await expect(page.getByText("Shared original requirements", { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Issue title", exact: true })).toHaveCount(0);
    const denied = await fetch(`${apiURL}/api/issues/${issue.id}`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${f.api.getToken()}`, "X-Workspace-ID": f.workspace.id }, body: JSON.stringify({ title: "Old ordinary writer must not replace this" }) });
    expect(denied.status).toBe(409);
    expect(await denied.json()).toMatchObject({ code: "unsupported_collaboration_action" });
    expect(await f.api.requestJSON(`${prefix}/operations/${requestId}/result`)).toEqual(receipt);
    await page.reload();
    await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("old-client-new-server-original-link.png"), fullPage: true });

    const legacyRequest = randomUUID();
    const legacyInput = { source_workspace_id: f.workspace.id, handler_user_id: f.actor.id, title: "Retained legacy creation receipt", description: "Existing human creation contract", attachment_ids: [] };
    const legacyIssue = await f.api.requestJSON<{ id: string }>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": legacyRequest }, body: legacyInput });
    await page.goto(`${oldWeb}/${f.workspace.slug}/issues/${legacyIssue.id}`);
    await expect(page.getByRole("heading", { name: legacyInput.title, exact: true })).toBeVisible();
    const historical = await f.api.requestJSON<{ id: string }>(`/api/collaboration/creations/${legacyRequest}?source_workspace_id=${f.workspace.id}`);
    expect(historical.id).toBe(legacyIssue.id);
    const replay = await f.api.requestJSON<{ id: string }>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": legacyRequest }, body: legacyInput });
    expect(replay.id).toBe(legacyIssue.id);
    expect(errors).toEqual([]);
  } finally { await f.db.end(); }
});
