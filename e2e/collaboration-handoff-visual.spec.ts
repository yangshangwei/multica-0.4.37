import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import pg from "pg";
import { expect, test } from "@playwright/test";
import type { CollaborationIssue } from "@multica/core/collaboration";
import { passwordActor } from "./fixtures/collaboration-offline-handoff";
import { deepLink, nativeScreenshot, openDesktop, responseEvidence } from "./fixtures/collaboration-native";
import type { AppearanceAPI } from "../apps/desktop/src/shared/appearance";

test.use({ actionTimeout: 20_000, trace: "off", viewport: { width: 768, height: 960 } });
for (const platform of ["Web", "Electron"] as const) {
  test(`${platform}: Chinese dark handoff notes at 768px and retained draft`, async ({ browser }, info) => {
    test.setTimeout(900_000);
    test.skip(process.env.MULTICA_HANDOFF_VISUAL_E2E !== "1", "Requires cleared task-owned visual/native review environment");
    const api = process.env.COLLABORATION_E2E_API_URL!, web = process.env.PLAYWRIGHT_BASE_URL!;
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
    expect((await db.query("SELECT current_database() AS name")).rows[0].name).toBe(process.env.TASK_DATABASE_NAME);
    expect(process.env.TASK_DATABASE_NAME).toMatch(/^multica_personal_work_handoff_/);
    const key = randomUUID().replaceAll("-", "").slice(0, 10);
    const actor = await passwordActor(api, `visual${key}`, "交接验收用户");
    const workspace = await actor.client.ensureWorkspace(`交接视觉 ${key}`, `visual-${key}`);
    const gate = (await db.query("SELECT creation_enabled FROM collaboration_execution_gate WHERE id=1")).rows[0].creation_enabled;
    await db.query("UPDATE collaboration_execution_gate SET creation_enabled=true WHERE id=1");
    const issue = await actor.client.requestJSON<CollaborationIssue>("/api/collaboration/issues", { method: "POST", headers: { "Idempotency-Key": randomUUID() }, body: {
      source_workspace_id: workspace.id, handler_user_id: actor.id, title: `中文交接说明与原生窗口验收 ${key}`, description: "保留已保存版本，逐步验证交接说明。", attachment_ids: [],
    } });
    const notes = "## 当前进展\n\n已完成导出任务的边界检查，仍需核对跨空间资料的可见范围。\n\n## 已确认决定\n\n保留原请求标识，失败后先查询原结果。\n\n## 待确认问题\n\n长中文标题与段落是否完整可读。\n\n## 下一步\n\n由接手人确认后继续处理。";
    await actor.client.requestJSON(`/api/collaboration/issues/${issue.id}/memory`, { method: "PUT", headers: { "Idempotency-Key": randomUUID() }, body: { expected_version: "0", content: notes } });
    const path = `/account?view=participating&issue=${issue.id}`;
    const context = platform === "Web" ? await browser.newContext({ viewport: { width: 768, height: 960 }, colorScheme: "dark" }) : null;
    const native = platform === "Electron" ? await openDesktop(mkdtempSync(join(tmpdir(), "handoff-native-review-")), { token: await actor.login(), deepLink: `multica://account${path.slice(8)}`, executablePath: process.env.MULTICA_HANDOFF_ELECTRON_EXECUTABLE }) : null;
    const page = native?.page ?? await context!.newPage();
    try {
      // The native harness seeds bearer identity once. authenticateWeb installs
      // an English-on-every-load script, which would fight this locale test.
      if (!native) await actor.authenticateWeb(page);
      if (native) await native.start(); else await page.goto(new URL(path, web).href);
      await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible({ timeout: 20_000 });
      await page.waitForLoadState("networkidle");
      await actor.client.requestJSON("/api/me", { method: "PATCH", body: { language: "zh-Hans" } });
      if (native) {
        await page.evaluate(() => (window as unknown as { desktopAPI: { appearance: AppearanceAPI } }).desktopAPI.appearance.set({ colorMode: "dark" }));
        const window = await native.app.browserWindow(page); await window.evaluate(w => w.setContentSize(768, 960)); await window.dispose();
      } else await page.evaluate(() => localStorage.setItem("theme", "dark"));
      await page.evaluate(() => { localStorage.setItem("multica-locale", "zh-Hans"); document.cookie = "multica-locale=zh-Hans; path=/; SameSite=Lax"; });
      await page.reload();
      if (native) await deepLink(native.app, path); else await page.goto(new URL(path, web).href);
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      await expect(page.getByRole("heading", { name: issue.title, exact: true })).toBeVisible();
      const opener = page.getByRole("button", { name: "交接说明", exact: true });
      await opener.click();
      const drawer = page.getByRole("dialog", { name: "交接说明", exact: true });
      const panel = drawer.locator("#memory");
      await expect(panel.getByText("由参与者维护，记录当前进展、已确认决定和下一步，方便接手人继续处理。", { exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await drawer.evaluate(async element => { await Promise.all(element.getAnimations({ subtree: true }).filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => undefined))); });
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const box = await drawer.boundingBox(); expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(769);
      const shot = info.outputPath(`${platform}-zh-dark-768.png`);
      if (native) await nativeScreenshot(native.app, page, shot); else await page.screenshot({ path: shot, animations: "disabled" });
      await info.attach("localized-geometry", { body: JSON.stringify({ platform, viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), box }), contentType: "application/json" });
      await panel.getByRole("button", { name: "编辑交接说明", exact: true }).click();
      const editor = panel.getByRole("textbox", { name: "交接说明（Markdown）", exact: true });
      const draft = `${notes}\n\n未保存的原生窗口草稿 ${key}`; await editor.fill(draft);
      const reviewDir = process.env.MULTICA_HANDOFF_NATIVE_REVIEW_DIRECTORY;
      if (native && reviewDir) {
        expect(reviewDir).toMatch(/^\/tmp\/handoff-20261207-g50bmj6i\//);
        mkdirSync(reviewDir, { recursive: true, mode: 0o700 });
        const window = await native.app.browserWindow(page);
        await window.evaluate(w => { w.setContentSize(1380, 960); w.setTitle("Handoff native pointer review"); w.show(); w.focus(); });
        const bounds = await window.evaluate(w => w.getBounds()); await window.dispose();
        await expect(drawer).toBeVisible();
        await nativeScreenshot(native.app, page, join(reviewDir, "before-os-click.png"));
        writeFileSync(join(reviewDir, "ready.json"), JSON.stringify({ title: "Handoff native pointer review", issueId: issue.id, platform, bounds, closeLabel: "关闭资料", draftMarker: key }), { mode: 0o600 });
        while (!existsSync(join(reviewDir, "release"))) {
          if (existsSync(join(reviewDir, "abort"))) throw new Error("Native OS review aborted before interaction; no OS acceptance recorded");
          await page.waitForTimeout(250);
        }
        await expect(drawer).toBeHidden();
        await expect(opener).toBeFocused();
        await opener.click(); await expect(editor).toHaveValue(draft);
        expect(await actor.client.requestJSON(`/api/collaboration/issues/${issue.id}/memory`)).toMatchObject({ version: "1", content: notes });
        await nativeScreenshot(native.app, page, join(reviewDir, "retained-draft-after-os-click.png"));
        writeFileSync(join(reviewDir, "verified.json"), JSON.stringify({ osCloseObserved: true, focusRestored: true, draftRetained: true, memoryVersion: "1", modelInvoked: false }), { mode: 0o600 });
      } else {
        await page.keyboard.press("Escape"); await expect(drawer).toBeHidden(); await opener.click(); await expect(editor).toHaveValue(draft);
      }
    } catch (error) {
      if (native) await info.attach("native-errors-and-responses", { body: JSON.stringify({ errors: native.errors, responses: responseEvidence.get(native.app) }), contentType: "application/json" });
      await page.screenshot({ path: info.outputPath("failure.png") }); await info.attach("failure-dom", { body: await page.locator("body").innerText(), contentType: "text/plain" }); throw error;
    } finally {
      if (native) await native.app.close(); else await context?.close();
      await db.query("UPDATE collaboration_execution_gate SET creation_enabled=$1 WHERE id=1", [gate]); await db.end();
    }
  });
}
