import { selectWorkflowStatus } from "./collaboration-human-workflow";
import { expect, type Frame, type Page, type Request } from "@playwright/test";
import type { CollaborationIssue, CollaborationOperation, CollaborationStatusOptions } from "@multica/core/collaboration";
import { selectHandoffRecipient } from "./collaboration-offline-handoff";

export type DirectedAction = "request_information" | "return_information" | "submit_acceptance";

/** Copied from collaboration-installed-main.spec.ts:21-49 (that spec only runs
 * in the packaged-image lane). Reload, then read the exact issue the page fetched. */
export async function refreshDirectedIssue(page: Page, issueId: string) {
  let navigated = false;
  const requests = new WeakSet();
  const navigation = (frame: Frame) => { if (frame === page.mainFrame()) navigated = true; };
  const observe = (value: Request) => {
    if (navigated && value.method() === "GET" && new URL(value.url()).pathname === `/api/collaboration/issues/${issueId}`) requests.add(value);
  };
  page.on("framenavigated", navigation);
  page.on("request", observe);
  try {
    const pending = page.waitForResponse((response) => requests.has(response.request()) && response.status() === 200);
    await page.reload();
    const response = await pending;
    expect(response.status()).toBe(200);
    // Read with the renderer's current identity. Native clients may use a
    // Bearer-authenticated proxy on a different host from browser cookies.
    const current = await page.evaluate(async (url) => {
      const token = localStorage.getItem("multica_token");
      const result = await fetch(url, { credentials: "include", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      return { status: result.status, body: result.ok ? await result.json() : null };
    }, response.url());
    expect(current.status).toBe(200);
    const issue: CollaborationIssue = current.body;
    expect(issue.id).toBe(issueId);
    const heading = page.getByRole("heading", { name: issue.title, exact: true });
    await expect(heading).toBeVisible();
    await expect(heading.locator("..").locator("..").locator("dl > div")
      .filter({ has: page.getByText("Handler", { exact: true }) }).locator("dd")).toContainText(issue.handler.name);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    return issue;
  } finally {
    page.off("framenavigated", navigation);
    page.off("request", observe);
  }
}

/** Copied from collaboration-installed-main.spec.ts:98-137: the Web form for a
 * directed handoff, asserting the single offered status and the exact observations sent. */
export async function directedFormThroughUI(page: Page, issueId: string, action: DirectedAction, note: string, recipient?: { id: string; name: string }, basis?: string) {
  const baseline = await refreshDirectedIssue(page, issueId);
  expect(baseline.capabilities[action]).toBe(true);
  const label = { request_information: "Request information", return_information: "Submit information", submit_acceptance: "Submit result" }[action];
  const optionsPending = page.waitForResponse((response) => new URL(response.url()).pathname === `/api/collaboration/issues/${issueId}/status-options`
    && new URL(response.url()).searchParams.get("action") === action && response.request().method() === "GET");
  await page.getByRole("button", { name: label, exact: true }).click();
  const form = page.locator("form").filter({ has: page.getByRole("heading", { name: label, exact: true }) });
  const optionsResponse = await optionsPending;
  expect(optionsResponse.status()).toBe(200);
  const options: CollaborationStatusOptions = await optionsResponse.json();
  expect(options.action).toBe(action);
  expect(options.options).toHaveLength(1);
  if (action === "request_information") {
    if (!recipient) throw new Error("Request information needs the exact participant recipient");
    await selectHandoffRecipient(page, form, recipient);
  }
  const simpleInformation = action === "request_information" && baseline.information_workflow?.managed !== true;
  const select = form.getByRole("combobox", { name: "Status after this action", exact: true });
  if (simpleInformation) await expect(select).toHaveCount(0);
  else {
    await select.click();
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await selectWorkflowStatus(page, form, options.default_status, options.options);
  }
  if (action === "return_information") {
    const request = baseline.current_information_request;
    if (!request) throw new Error("Return information needs the current open request");
    await expect(form.getByText(`Requested by ${request.requester.name}`, { exact: true })).toBeVisible();
    if (request.note.trim() !== "") await expect(form.getByText(request.note, { exact: true })).toBeVisible();
  }
  if (action === "submit_acceptance") {
    if (!basis?.trim()) throw new Error("Submitting a result requires its explicit basis");
    await form.getByLabel("Result", { exact: true }).fill(note);
    await form.getByLabel("Basis", { exact: true }).fill(basis);
  } else {
    await form.getByLabel(simpleInformation ? "Information needed" : "Note", { exact: true }).fill(note);
  }
  const endpoint = `/api/collaboration/issues/${issueId}/${action === "request_information" ? "handoffs" : action === "return_information" ? "information-returns" : "acceptance-submissions"}`;
  const pending = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint && response.request().method() === "POST");
  await form.getByRole("button", { name: action === "submit_acceptance" ? "Submit result" : action === "request_information" ? "Send information request" : "Submit information", exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const receipt: CollaborationOperation = await response.json();
  const input: Record<string, unknown> = response.request().postDataJSON();
  const requestId = response.request().headers()["idempotency-key"]!;
  expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(input).toMatchObject({ expected_collaboration_revision: baseline.collaboration_revision, expected_lifecycle_epoch: baseline.lifecycle_epoch,
    expected_participant_epoch: baseline.write_context!.participant_epoch, expected_account_epoch: baseline.write_context!.account_epoch,
    expected_status: options.default_status, status_options_version: options.status_options_version, note });
  if (action === "return_information") expect(input.information_request_id).toBe(baseline.current_information_request!.id);
  if (action === "submit_acceptance") expect(input).toMatchObject({ basis, attachment_ids: [] });
  await expect(form).toHaveCount(0);
  return { receipt, input, requestId, baseline, selectedStatus: options.default_status };
}
