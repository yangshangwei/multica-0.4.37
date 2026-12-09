import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import pg from "pg";
import { TestApiClient } from "./fixtures";
import { assertCompatibilitySources, compatibilityAllocation } from "./fixtures/collaboration-conversion-compatibility";
import { ConversionOptionsSchema, ConversionPreparationSchema, ConversionResultSchema } from "../packages/core/collaboration/conversion-schema";

test.skip(!Object.keys(process.env).some(key => key.startsWith("DISPATCH_COMPAT_")), "Requires pinned task-owned compatibility environments");
test.setTimeout(120_000);

async function fixture(direction: "old" | "new") {
  const allocation = compatibilityAllocation(process.env, direction);
  assertCompatibilitySources(allocation, resolve(import.meta.dirname, ".."));
  const db = new pg.Client(process.env.DATABASE_URL);
  try {
    await db.connect();
    expect((await db.query("SELECT current_database() AS name")).rows[0]?.name).toBe(allocation.database);
    const api = new TestApiClient();
    const username = `compat_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    const password = `Compat-${randomUUID()}-9a!`;
    const actor = await api.registerPassword(username, password, "Compatibility reviewer");
    await api.requestJSON("/api/me/onboarding", { method: "PATCH", body: { questionnaire: { source: ["friends_colleagues"] } } });
    await api.requestJSON("/api/me/onboarding/complete", { method: "POST" });
    const workspace = await api.ensureWorkspace("Compatibility source", `compat-${randomUUID().slice(0, 12)}`);
    api.setWorkspaceSlug(""); api.setWorkspaceId(workspace.id);
    await db.query("UPDATE collaboration_execution_gate SET creation_enabled=true");
    return { api, db, actor, username, password, workspace, ...allocation };
  } catch (error) { await db.end(); throw error; }
}

async function login(page: Page, apiURL: string, username: string, password: string) {
  const response = await page.request.post(`${apiURL}/auth/login`, { data: { username, password } });
  expect(response.status()).toBe(200);
  expect((await page.context().cookies(apiURL)).some(cookie => cookie.name === "multica_auth" && cookie.httpOnly)).toBe(true);
  await page.addInitScript(() => { localStorage.setItem("multica-locale", "en"); localStorage.setItem("multica:chat:isOpen", "false"); });
}

test("new-client-old-server reads v0.9.1 conversion capabilities while preserving ordinary editing and triage acceptance", async ({ page }, info) => {
  const f = await fixture("old");
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  try {
    const issue = await f.api.createIssue("Ordinary old-server task", { description: "Retained old-server description", status: "todo" });
    await login(page, f.apiURL, f.username, f.password);
    await page.goto(`${f.webURL}/${f.workspace.slug}/issues/${issue.id}`);
    await page.getByRole("button", { name: "Ordinary old-server task", exact: true }).click();
    const title = page.getByRole("textbox", { name: "Issue title", exact: true });
    await title.fill("Ordinary old-server task edited");
    await title.press("Tab");
    await expect.poll(async () => (await f.api.requestJSON<{ title: string }>(`/api/issues/${issue.id}`)).title).toBe("Ordinary old-server task edited");
    const prefix = `/api/issues/${issue.id}/collaboration-conversion`;
    const before = ConversionOptionsSchema.parse(await f.api.requestJSON(`${prefix}/options`));
    expect(before).toMatchObject({ protocol_version: 1, conversion_version: 1, human_delivery_version: 1, eligible: true, mode: "convert" });
    const conversionWrites: string[] = [];
    page.on("request", request => {
      if (new URL(request.url()).pathname.startsWith(prefix) && !["GET", "HEAD", "OPTIONS"].includes(request.method())) conversionWrites.push(request.method());
    });
    await page.getByRole("button", { name: /Issue actions|More actions|Task actions/i }).first().click();
    await page.getByRole("menuitem", { name: "Convert and dispatch", exact: true }).click();
    const conversion = page.getByRole("dialog", { name: "Dispatch as collaboration", exact: true });
    await expect(conversion.getByRole("button", { name: "Prepare shared materials", exact: true })).toBeEnabled();
    await expect(conversion.getByRole("button", { name: "Confirm and dispatch" })).toHaveCount(0);
    await conversion.getByRole("button", { name: "Close", exact: true }).click();
    await expect(conversion).toBeHidden();
    expect(conversionWrites).toEqual([]);
    const after = ConversionOptionsSchema.parse(await f.api.requestJSON(`${prefix}/options`));
    expect(after).toMatchObject({ eligible: true, mode: "convert", expected_issue_revision: before.expected_issue_revision });
    const retained = await f.api.requestJSON<{ title: string; description: string; collaboration?: unknown }>(`/api/issues/${issue.id}`);
    expect(retained).toMatchObject({ title: "Ordinary old-server task edited", description: "Retained old-server description" });
    expect(retained.collaboration).toBeFalsy();
    expect(await f.api.countIssueDispatches(issue.id)).toBe(0);
    const pending = await f.api.requestJSON<{ issue: { id: string } }>("/api/triage/items", { method: "POST", body: { request_id: randomUUID(), title: "Old-server intake remains usable" } });
    await page.goto(`${f.webURL}/${f.workspace.slug}/triage`);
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
  const apiURL = f.apiURL;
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
    await page.goto(`${f.webURL}/${f.workspace.slug}/issues/${issue.id}`);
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
    await page.goto(`${f.webURL}/${f.workspace.slug}/issues/${legacyIssue.id}`);
    await expect(page.getByRole("heading", { name: legacyInput.title, exact: true })).toBeVisible();
    const historical = await f.api.requestJSON<{ id: string }>(`/api/collaboration/creations/${legacyRequest}?source_workspace_id=${f.workspace.id}`);
    expect(historical.id).toBe(legacyIssue.id);
    const replay = await f.api.requestJSON<{ id: string }>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": legacyRequest }, body: legacyInput });
    expect(replay.id).toBe(legacyIssue.id);
    expect(errors).toEqual([]);
  } finally { await f.db.end(); }
});
