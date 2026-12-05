import { selectWorkflowStatus } from "./collaboration-human-workflow";
import { createHash, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { expect, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import type { CollaborationIssue, CollaborationOperation, CollaborationStatusOptions } from "@multica/core/collaboration";
import { TestApiClient } from "../fixtures";
import { revealCollaborationDisclosure } from "./collaboration-disclosures";
import { refreshDirectedIssue } from "./collaboration-handoff-chain";
import { selectCollaborationRecipient } from "./collaboration-offline-handoff";

export const issueRoot = (id: string) => `/api/collaboration/issues/${id}`;
export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const readIssue = (actor: { client: TestApiClient }, id: string) => actor.client.requestJSON<CollaborationIssue>(issueRoot(id));

export interface BizActor {
  client: TestApiClient; id: string; name: string; username: string;
  authenticateInstalled: (login: (credentials: { username: string; password: string; userId: string }) => Promise<unknown>) => Promise<unknown>;
  authenticateWeb(page: Page): Promise<void>;
}

/** A synthetic, onboarded password account with a business display name. */
export async function bizActor(apiUrl: string, key: string, name: string, suffix: string): Promise<BizActor> {
  const client = new TestApiClient();
  const username = `biz${key}${suffix}`, password = `Biz-${randomUUID()}!`;
  const user = await client.registerPassword(username, password, name);
  const onboarded = await client.requestJSON<{ onboarded_at: string | null }>("/api/me/onboarding/complete", { method: "POST", body: {} });
  expect(onboarded.onboarded_at).not.toBeNull();
  return { client, id: user.id, name, username,
    authenticateInstalled: (login) => login({ username, password, userId: user.id }),
    async authenticateWeb(page: Page) {
      const response = await page.request.post(`${apiUrl}/auth/login`, { data: { username, password } });
      expect(response.status()).toBe(200);
      const cookies = await page.context().cookies(apiUrl);
      expect(cookies.some((cookie) => cookie.name === "multica_auth" && cookie.httpOnly)).toBe(true);
    } };
}

export async function openActor(browser: Browser, actor: Pick<BizActor, "name" | "authenticateWeb">, contexts: BrowserContext[], errors: string[]): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  await context.addInitScript(() => { localStorage.setItem("multica-locale", "en"); localStorage.setItem("multica:chat:isOpen", "false"); });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${actor.name}: ${error.message}`));
  await actor.authenticateWeb(page);
  return page;
}

export async function showIssue(page: Page, baseURL: string, issue: { id: string; title: string }) {
  await page.goto(new URL(`/account?view=participating&issue=${issue.id}`, baseURL).href);
  await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
}

export async function simpleWorkflow(page: Page, issueId: string, action: "invite" | "transfer", target: { id: string; name: string }, note = "") {
  await refreshDirectedIssue(page, issueId);
  const label = action === "invite" ? "Add participant" : "Transfer";
  const button = page.getByRole("button", { name: label, exact: true }).or(page.getByRole("menuitem", { name: label, exact: true }));
  if (!await button.isVisible()) await revealCollaborationDisclosure(page, "More actions");
  await button.click();
  const form = page.locator("form").filter({ has: page.getByRole("heading", { name: label, exact: true }) });
  await selectCollaborationRecipient(page, form, target);
  if (action === "transfer") await form.getByLabel("Note", { exact: true }).fill(note);
  const path = `${issueRoot(issueId)}/${action === "invite" ? "participants" : "handoffs"}`;
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === "POST");
  await form.getByRole("button", { name: "Confirm", exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const receipt: CollaborationOperation = await response.json();
  expect(receipt.code).toBe(action === "invite" ? "participant_added" : "transferred");
  await expect(form).toHaveCount(0);
  return { receipt, input: response.request().postDataJSON(), request_id: response.request().headers()["idempotency-key"]! };
}

export async function decideClosureResult(page: Page, issueId: string, target?: { id: string; name: string }, reason = "") {
  const baseline = await refreshDirectedIssue(page, issueId);
  const submission = baseline.delivery?.current;
  if (!submission) throw new Error("Expected a pending delivery");
  const action = target ? "return_acceptance" : "complete";
  const label = target ? "Return for revision" : "Accept and complete";
  const optionsPending = page.waitForResponse(response => new URL(response.url()).pathname === `${issueRoot(issueId)}/status-options`
    && new URL(response.url()).searchParams.get("action") === action && response.request().method() === "GET");
  await page.getByRole("button", { name: label, exact: true }).click();
  const optionsResponse = await optionsPending;
  expect(optionsResponse.status()).toBe(200);
  const options: CollaborationStatusOptions = await optionsResponse.json();
  const form = page.getByRole("form", { name: label, exact: true });
  await expect(form.locator(`[data-submission-id="${submission.id}"]`)).toHaveCount(1);
  if (target) {
    await selectCollaborationRecipient(page, form, target);
    await form.getByLabel("Revision reason", { exact: true }).fill(reason);
  }
  await selectWorkflowStatus(page, form, options.default_status, options.options);
  const path = `${issueRoot(issueId)}/${target ? "acceptance-returns" : "lifecycle"}`;
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === "POST");
  await form.getByRole("button", { name: label, exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const receipt: CollaborationOperation = await response.json();
  expect(receipt.code).toBe(target ? "acceptance_returned" : "completed");
  const input: Record<string, unknown> = response.request().postDataJSON();
  expect(input).toMatchObject({ submission_id: submission.id, status_options_version: options.status_options_version });
  await expect(form).toHaveCount(0);
  return { receipt, input, submission_id: submission.id, request_id: response.request().headers()["idempotency-key"]! };
}

/** Initiator removes a participant through the Participants list and its confirmation. */
export async function removeParticipantInUI(page: Page, issueId: string, target: { id: string; name: string }) {
  await refreshDirectedIssue(page, issueId);
  const toggle = page.getByRole("button", { name: "Participants", exact: true });
  if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
  const row = page.getByRole("list", { name: "Participants", exact: true }).locator(`[data-participant-id="${target.id}"]`);
  await row.getByRole("button", { name: `Actions for ${target.name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: `Remove ${target.name}`, exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(`Remove ${target.name}?`);
  const pending = page.waitForResponse((response) => new URL(response.url()).pathname === `${issueRoot(issueId)}/participants/${target.id}/remove`
    && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Remove participant", exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const receipt: CollaborationOperation = await response.json();
  expect(receipt.code).toBe("participant_removed");
  return receipt;
}

export async function rawCall(apiUrl: string, actor: Pick<BizActor, "client">, path: string, method = "GET", body?: unknown) {
  const response = await fetch(`${apiUrl}${path}`, { method, headers: { Authorization: `Bearer ${actor.client.getToken()!}`, "Content-Type": "application/json",
    ...(method === "GET" ? {} : { "Idempotency-Key": randomUUID() }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let parsed: unknown = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  return { status: response.status, body: parsed as Record<string, unknown> | null, text };
}

export interface WorkbenchItem { id: string; title?: string }
export async function workbench(actor: Pick<BizActor, "client">, view: "current" | "participating") {
  const page = await actor.client.requestJSON<{ items: WorkbenchItem[]; total: number }>(`/api/me/workbench?view=${view}&limit=100`);
  return page.items.map((item) => item.id);
}

export interface BizNotification { id: string; issue_id: string; kind: string; can_open: boolean; issue_title: string | null }
export async function notifications(actor: Pick<BizActor, "client">, issueId: string) {
  const page = await actor.client.requestJSON<{ items: BizNotification[] }>("/api/me/collaboration-notifications?limit=100&include_archived=true");
  return page.items.filter((item) => item.issue_id === issueId);
}

/** Ordered business-step evidence written with owner-only permissions. */
export class Evidence {
  readonly steps: { step: string; at: string; facts: unknown }[] = [];
  readonly data: Record<string, unknown> = {};
  constructor(readonly scenario: string, readonly info: TestInfo) {}
  record(step: string, facts: unknown = {}) { this.steps.push({ step, at: new Date().toISOString(), facts }); }
  async shot(page: Page, name: string) {
    try { await page.screenshot({ path: this.info.outputPath(`${name}.png`), fullPage: true, timeout: 10_000 }); }
    catch { this.record(`screenshot unavailable: ${name}`); }
  }
  async write(result: "passed" | "failed", extra: Record<string, unknown>) {
    const encoded = JSON.stringify({ scenario: this.scenario, result, ...this.data, ...extra, steps: this.steps }, null, 2);
    expect(encoded, "Evidence must not contain credential-shaped values").not.toMatch(/\b(?:mcb_|mct_|mdt_|mat_|mul_)[A-Za-z0-9_.-]+/);
    const path = this.info.outputPath(`${this.scenario}-evidence.json`);
    writeFileSync(path, encoded, { mode: 0o600 });
    await this.info.attach(`${this.scenario}-evidence`, { path, contentType: "application/json" });
  }
}
