import { createHash, randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { CollaborationIssueSchema, type CollaborationIssue } from "../packages/core/collaboration/schema";
import {
  assertFourRoleNoExecution, fourRoleDirectory, fourRoleEnvironment, loadFourRoleActors,
  readFourRoleManifest, submitFourRoleResult, type FourRoleActor,
} from "./fixtures/collaboration-four-role-acceptance";
import { commentThroughUI } from "./fixtures/collaboration-human-workflow";
import { decideClosureResult, simpleWorkflow } from "./fixtures/collaboration-business-scenarios";
import { deepLink, nativeScreenshot, openDesktop, type NativeHarness } from "./fixtures/collaboration-native";
import { revealCollaborationDisclosure } from "./fixtures/collaboration-disclosures";

// This explicit retained-data lane never registers another account or deletes
// tasks, profiles, uploads, downloads, credentials, or earlier failure evidence.
test.use({ actionTimeout: 20_000, trace: "off", screenshot: "off" });

type Desktop = Awaited<ReturnType<typeof openDesktop>>;
interface TabState {
  sessionOwner: string | null;
  accountGroup: { tabs: { id: string; url: string; history: { stack: string[] } }[] } | null;
  byWorkspace: Record<string, unknown>;
}

const accountPath = (id: string) => `/account?view=participating&issue=${id}`;
const issuePath = (id: string) => `/api/collaboration/issues/${id}`;
const digest = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");

async function readIssue(actor: FourRoleActor, id: string): Promise<CollaborationIssue> {
  return CollaborationIssueSchema.parse(await actor.client.requestJSON(issuePath(id)));
}

async function tabState(page: Page): Promise<TabState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("multica_tabs") ?? "null").state);
}

async function loginInNativeForm(native: Desktop, actor: FourRoleActor) {
  await actor.authenticateInstalled(async (credentials) => {
    await expect(native.page.locator("#password-username")).toBeVisible();
    await native.page.locator("#password-username").fill(credentials.username);
    await native.page.locator("#password-value").fill(credentials.password);
    const pending = native.page.waitForResponse(response => new URL(response.url()).pathname === "/auth/login"
      && response.request().method() === "POST");
    await native.page.locator("#password-form").getByRole("button", { name: "Sign in", exact: true }).click();
    const response = await pending;
    expect(response.status()).toBe(200);
    expect((await response.json()).user.id).toBe(credentials.userId);
    await expect(native.page.locator("#password-username")).toHaveCount(0);
  });
  // Shared workflow helpers read the exact current HTTP response with the
  // browser-owned API context, which must be authenticated independently too.
  await actor.authenticateWeb(native.page);
  await expect.poll(async () => (await tabState(native.page)).sessionOwner)
    .toBe(JSON.stringify([fourRoleEnvironment().api, actor.id]));
}

async function showNativeIssue(native: Desktop, issue: Pick<CollaborationIssue, "id" | "title">) {
  await deepLink(native.app, accountPath(issue.id));
  await expect(native.page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
}

async function nativeCapture(native: Desktop, info: TestInfo, name: string, title: string) {
  const target = native.page.getByRole("heading", { name: title, exact: true });
  await target.scrollIntoViewIfNeeded();
  await native.page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
  });
  await expect(target).toBeInViewport({ ratio: 1 });
  await nativeScreenshot(native.app, native.page, info.outputPath(`${name}.png`));
}

async function nativeDownload(native: Desktop, name: string, bytes: Buffer, destination: string) {
  await revealCollaborationDisclosure(native.page, "Attachments");
  const panel = native.page.getByRole("region", { name: "Attachments", exact: true });
  await expect(panel.getByRole("button", { name: `Download ${name}`, exact: true })).toBeVisible();
  await native.app.evaluate(({ session }, path) => {
    const receipt: { state: string | null; filename: string | null } = { state: null, filename: null };
    (globalThis as unknown as { fourRoleDownload: typeof receipt }).fourRoleDownload = receipt;
    session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(path);
      item.once("done", (_event, state) => {
        receipt.state = state;
        receipt.filename = item.getFilename();
      });
    });
  }, destination);
  await panel.getByRole("button", { name: `Download ${name}`, exact: true }).click();
  await expect.poll(() => native.app.evaluate(() => (globalThis as unknown as {
    fourRoleDownload: { state: string | null; filename: string | null };
  }).fourRoleDownload), { timeout: 20_000 }).toEqual({ state: "completed", filename: name });
  expect(readFileSync(destination)).toEqual(bytes);
  const drawer = native.page.getByRole("dialog", { name: "Attachments", exact: true });
  await native.page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  return { filename: name, saved_path: destination, bytes: bytes.length, sha256: digest(bytes), state: "completed" };
}

test("four retained role accounts deliver in Electron, download evidence, restart and isolate account switches", async ({ browserName: _browserName }, info) => {
  test.setTimeout(600_000);
  test.skip(process.env.E2E_FOUR_ROLE_ACCEPTANCE !== "1", "Requires explicit retained four-role acceptance opt-in");
  const env = fourRoleEnvironment();
  const manifest = readFourRoleManifest();
  const renderer = process.env.COLLABORATION_ELECTRON_RENDERER_URL;
  if (!renderer || !["localhost", "127.0.0.1"].includes(new URL(renderer).hostname)) {
    throw new Error("An explicit production loopback Desktop renderer is required");
  }
  const config = await fetch(`${env.api}/api/config`);
  expect(config.status).toBe(200);
  expect(await config.json()).toMatchObject({ auth_mode: "password" });
  const preflight = await fetch(`${env.api}/api/config`, { method: "OPTIONS", headers: {
    Origin: new URL(renderer).origin, "Access-Control-Request-Method": "GET",
    "Access-Control-Request-Headers": "authorization,content-type",
  } });
  expect(preflight.headers.get("access-control-allow-origin")).toBe(new URL(renderer).origin);

  const actors = await loadFourRoleActors();
  const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const runDirectory = join(fourRoleDirectory(), "desktop", runId);
  mkdirSync(runDirectory, { recursive: true, mode: 0o700 });
  const active = new Set<Desktop>();
  const all: Desktop[] = [];
  const steps: { at: string; step: string; facts: unknown }[] = [];
  const issues: { key: string; id: string; title: string; url: string; expected_state: string }[] = [];
  const evidence: Record<string, unknown> = {
    run_id: runId, task: manifest.task, api_url: env.api, web_url: env.web, renderer_url: renderer,
    native_platform: process.platform, harness: "production renderer/preload and selected production Main IPC; not an installed application or installer",
    accounts: manifest.accounts, profiles: {}, issues, steps, outcome: "running",
  };
  const evidencePath = join(runDirectory, "desktop-evidence.json");
  const persist = () => {
    writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
    chmodSync(evidencePath, 0o600);
  };
  const record = (step: string, facts: unknown = {}) => { steps.push({ at: new Date().toISOString(), step, facts }); persist(); };
  const close = async (native: Desktop) => { await native.app.close(); active.delete(native); };
  const create = async (key: string, recipient: FourRoleActor) => {
    const created = CollaborationIssueSchema.parse(await actors.product.client.requestJSON("/api/collaboration/issues", {
      method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
        source_workspace_id: manifest.workspace.id, handler_user_id: recipient.id,
        title: `[四角色验收-20261201] ${key} ${runId}`,
        description: "【合成验收样例】原生客户端订单导出交付；四个真实账号执行交接、测试、交付与验收。此数据和附件保留供复查。",
        attachment_ids: [],
      },
    }));
    expect(created).toMatchObject({ human_delivery_version: 1, creator: { user_id: actors.product.id }, handler: { user_id: recipient.id } });
    issues.push({ key, id: created.id, title: created.title, url: `${env.web}${accountPath(created.id)}`, expected_state: "created" });
    record("retained task created via API setup", { key, issue_id: created.id, handler: recipient.id });
    return created;
  };
  const open = async (actor: FourRoleActor, issue: CollaborationIssue, profile?: string, restart = false) => {
    const path = profile ?? join(runDirectory, `profile-${actor.role}`);
    mkdirSync(path, { recursive: true, mode: 0o700 });
    const native = await openDesktop(path);
    active.add(native); all.push(native);
    await native.start();
    if (restart) {
      await expect(native.page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
      await expect(native.page.locator("#password-username")).toHaveCount(0);
      await actor.authenticateWeb(native.page);
      record("native process restart restored authenticated task without token injection", { role: actor.role, issue_id: issue.id, profile: path });
    } else {
      await loginInNativeForm(native, actor);
      await showNativeIssue(native, issue);
      record("actual native password form login", { role: actor.role, user_id: actor.id });
    }
    (evidence.profiles as Record<string, string>)[actor.role] = path;
    persist();
    return { native, profile: path };
  };

  persist();
  try {
    const main = await create("Desktop交接与验收", actors.project);
    const project = await open(actors.project, main);
    await simpleWorkflow(project.native.page, main.id, "transfer", actors.dev, "项目安排研发完成订单导出，之后由测试复核。");
    expect((await readIssue(actors.product, main.id)).handler.user_id).toBe(actors.dev.id);
    record("project transferred native task to development");

    let development = await open(actors.dev, main);
    await commentThroughUI(development.native.page, main.id, "【合成样例】研发已完成订单字段与合计校验，交由测试复核。");
    await simpleWorkflow(development.native.page, main.id, "transfer", actors.test, "请核对订单号、金额、日期及导出结果。");
    const qa = await open(actors.test, main);
    await commentThroughUI(qa.native.page, main.id, "【合成样例】测试复核通过，建议提交产品验收；此评论不是正式交付。");
    expect((await readIssue(actors.product, main.id)).delivery?.current).toBeNull();
    await simpleWorkflow(qa.native.page, main.id, "transfer", actors.dev, "测试复核通过，请研发提交结果及依据。");
    expect((await readIssue(actors.product, main.id)).handler.user_id).toBe(actors.dev.id);
    record("developer and tester exchanged responsibility through native forms; comments did not submit a result");

    await showNativeIssue(development.native, main);
    const draft = `【合成样例】原生重启保留的研发进度草稿 ${runId}`;
    await development.native.page.getByRole("form", { name: "Comments", exact: true }).getByLabel("Add comment", { exact: true }).fill(draft);
    await expect.poll(() => development.native.page.evaluate(value => Object.values(localStorage).some(entry => entry.includes(value)), draft))
      .toBe(true);
    const previousProfile = development.profile;
    await close(development.native);
    development = await open(actors.dev, main, previousProfile, true);
    await expect(development.native.page.getByRole("form", { name: "Comments", exact: true }).getByLabel("Add comment", { exact: true })).toHaveValue(draft);
    await commentThroughUI(development.native.page, main.id, draft);
    record("unsent comment draft survived a real Electron process restart", { issue_id: main.id });

    const report = { name: "native-order-export-acceptance.txt", body: `【合成验收材料】\n订单导出原生交付\n订单号、金额、日期与合计已复核。\n运行标识：${runId}\n` };
    const submitted = await submitFourRoleResult(development.native.page, main.id,
      "【合成样例】订单导出已完成并经测试复核，提交产品验收。", "研发说明、测试评论及本次随交付提交的验证材料。", report);
    const pending = await readIssue(actors.product, main.id);
    expect(pending.delivery?.current).toMatchObject({ author_user_id: actors.dev.id, attachment_ids: [submitted.attachmentId] });
    record("developer submitted the native result with a real uploaded attachment", { submission_id: pending.delivery?.current?.id, attachment_id: submitted.attachmentId });

    const product = await open(actors.product, main);
    const accepted = await decideClosureResult(product.native.page, main.id);
    expect(accepted.submission_id).toBe(submitted.receipt.delivery_confirmation?.submission_id);
    const completed = await readIssue(actors.product, main.id);
    expect(completed).toMatchObject({ status_category: "done", delivery: { latest: {
      id: accepted.submission_id, author_user_id: actors.dev.id,
      decision: { kind: "accepted", actor_user_id: actors.product.id },
    } } });
    issues.find(issue => issue.id === main.id)!.expected_state = "done";
    const download = await nativeDownload(product.native, report.name, Buffer.from(report.body), join(runDirectory, report.name));
    record("product accepted the exact native submission and downloaded identical file bytes through production IPC", { submission_id: accepted.submission_id, download });
    await nativeCapture(product.native, info, "desktop-accepted", main.title);
    await nativeCapture(development.native, info, "desktop-development", main.title);

    const guard = await create("Desktop账号隔离私有样例", actors.product);
    await showNativeIssue(product.native, guard);
    const privateDraft = `【合成样例】仅产品账号的未发送草稿 ${runId}`;
    await product.native.page.getByRole("form", { name: "Comments", exact: true }).getByLabel("Add comment", { exact: true }).fill(privateDraft);
    const oldTabs = await tabState(product.native.page);
    const oldId = oldTabs.accountGroup?.tabs[0]?.id;
    expect(oldId).toBeTruthy();
    await product.native.page.getByRole("navigation", { name: "Application navigation", exact: true })
      .getByRole("button", { name: actors.product.name, exact: true }).click();
    await product.native.page.getByRole("menuitem", { name: "Log out", exact: true }).click();
    // Desktop uses bearer storage; its real logout clears the native session
    // locally rather than sending the Web-only cookie logout request.
    await expect(product.native.page.locator("#password-username")).toBeVisible();
    expect(await product.native.page.evaluate(() => localStorage.getItem("multica_token"))).toBeNull();
    await loginInNativeForm(product.native, actors.test);
    const switched = await tabState(product.native.page);
    expect(switched.sessionOwner).toBe(JSON.stringify([env.api, actors.test.id]));
    expect(switched.accountGroup?.tabs[0]?.id).not.toBe(oldId);
    expect(JSON.stringify(switched)).not.toContain(guard.id);
    expect(switched.byWorkspace).toEqual({});
    await expect(product.native.page.getByRole("heading", { name: guard.title, exact: true })).toHaveCount(0);
    const forbidden = await product.native.page.request.get(`${env.api}${issuePath(guard.id)}`);
    expect(forbidden.status()).toBe(404);
    expect(await forbidden.text()).not.toContain(guard.title);
    await deepLink(product.native.app, accountPath(guard.id));
    await expect(product.native.page.getByRole("region", { name: "Issue detail", exact: true })
      .getByText("You no longer have access to this issue.", { exact: true })).toBeVisible();
    await expect(product.native.page.getByRole("heading", { name: guard.title, exact: true })).toHaveCount(0);
    expect(await product.native.page.evaluate(value => Object.values(localStorage).some(entry => entry.includes(value)), privateDraft)).toBe(false);
    record("real logout and different-account login cleared prior task, workspace tabs and draft; direct native link denied", {
      previous_user_id: actors.product.id, current_user_id: actors.test.id, private_issue_id: guard.id, denied_status: forbidden.status(),
    });
    issues.find(issue => issue.id === guard.id)!.expected_state = "product-only";

    await showNativeIssue(product.native, main);
    await nativeCapture(product.native, info, "desktop-switched-tester", main.title);
    const noExecution = await assertFourRoleNoExecution(issues.map(issue => issue.id));
    const nativeFacts = [];
    for (const native of active) {
      expect(native.errors).toEqual([]);
      expect(native.accountHeaders.every(headers => !headers["x-workspace-id"] && !headers["x-workspace-slug"])).toBe(true);
      const facts = await native.app.evaluate(() => (globalThis as unknown as { desktopAccountAcceptance: NativeHarness }).desktopAccountAcceptance.evidence);
      expect(facts.daemonStarts).toBe(0);
      nativeFacts.push({ daemon_starts: facts.daemonStarts, private_account_requests: native.accountHeaders.length });
    }
    expect(all.flatMap(native => native.errors)).toEqual([]);
    const sourceRoot = resolve(process.env.COLLABORATION_ELECTRON_SOURCE_ROOT ?? ".");
    evidence.native_sources = ["e2e/fixtures/collaboration-account-electron.mjs", "apps/desktop/out/preload/index.js", "apps/desktop/out/renderer/index.html"]
      .map(file => ({ file, sha256: digest(readFileSync(join(sourceRoot, file))) }));
    record("native sessions and retained tasks verified", { native_sessions: nativeFacts, shared_execution_counts: noExecution });
    evidence.outcome = "passed";
  } catch (error) {
    evidence.outcome = "failed";
    evidence.failure = error instanceof Error ? error.message : String(error);
    for (const [index, native] of [...active].entries()) {
      // Avoid screenshots of credentials if failure happened during sign-in.
      if (await native.page.locator("#password-value").count().catch(() => 1) === 0) {
        await nativeScreenshot(native.app, native.page, info.outputPath(`desktop-failure-${index}.png`)).catch(() => undefined);
      }
    }
    throw error;
  } finally {
    const closed = await Promise.allSettled([...active].map(native => native.app.close()));
    evidence.session_close_failures = closed.filter(result => result.status === "rejected").length;
    if (evidence.session_close_failures !== 0) evidence.outcome = "failed";
    evidence.finished_at = new Date().toISOString();
    persist();
    await info.attach("retained-native-evidence", { path: evidencePath, contentType: "application/json" });
    expect(evidence.session_close_failures).toBe(0);
  }
});
