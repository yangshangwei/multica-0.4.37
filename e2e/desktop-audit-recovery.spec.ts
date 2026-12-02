import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, expect, _electron as electron } from "@playwright/test";
import { TestApiClient } from "./fixtures";

test("desktop keeps the matching issue through search failure and its draft through a failed save and reload", async ({}, testInfo) => {
  const renderer = process.env.CHANGELOG_ELECTRON_RENDERER_URL;
  test.skip(!renderer || !process.env.CHANGELOG_E2E_API_URL, "Requires the local desktop renderer and API fixture");
  test.setTimeout(90_000);
  const root = resolve(import.meta.dirname, "..");
  const slug = `audit-${randomUUID().slice(0, 8)}`;
  const api = new TestApiClient();
  await api.login(`${slug}@example.invalid`, "Desktop recovery");
  const ws = await api.ensureWorkspace("Desktop recovery", slug);
  const profile = mkdtempSync(join(tmpdir(), "desktop-audit-"));
  let app;
  try {
    await api.markUserOnboarded();
    await api.requestJSON("/api/me", { method: "PATCH", body: { language: "zh-Hans" } });
    const issue = await api.createIssue("Audit recovery fixture");
    app = await electron.launch({
      executablePath: join(root, "apps/desktop/node_modules/electron/dist", process.platform === "darwin" ? "Electron.app/Contents/MacOS/Electron" : process.platform === "win32" ? "electron.exe" : "electron"),
      args: [join(root, "e2e/fixtures/changelog-electron.cjs")],
      env: { ...process.env, CHANGELOG_ELECTRON_PROFILE: profile },
    });
    const page = await app.firstWindow();
    await page.waitForURL(new URL(renderer!).href);
    await page.context().addInitScript((token) => {
      localStorage.setItem("multica_token", token);
      localStorage.setItem("multica-locale", "zh-Hans");
      localStorage.setItem("multica:chat:isOpen", "false");
    }, api.getToken()!);
    await page.reload();
    const search = page.getByRole("button", { name: "搜索...", exact: true });
    await expect(search).toBeVisible({ timeout: 30_000 });
    await search.click();
    const projects = "**/api/projects/search?*";
    await page.route(projects, (route) => route.fulfill({ status: 503, body: "{}" }));
    const input = page.getByPlaceholder("输入命令或关键词搜索...");
    await input.fill("Audit recovery fixture");
    await expect(page.getByText("暂时无法搜索项目。")).toBeVisible();
    const match = page.getByRole("option", { name: /Audit recovery fixture/i });
    await expect(match).toBeVisible();
    await page.setViewportSize({ width: 900, height: 600 });
    await page.screenshot({ path: testInfo.outputPath("search-partial-900.png") });
    await page.unroute(projects);
    await page.getByRole("button", { name: "重试", exact: true }).press("Enter");
    await expect(page.getByText("暂时无法搜索项目。")).toHaveCount(0);
    await match.click();
    const editor = page.getByRole("textbox", { name: "任务描述", exact: true });
    await expect(editor).toBeVisible();
    const target = `**/api/issues/${issue.id}`;
    await page.route(target, (route) => route.request().method() === "PUT" ? route.abort("connectionfailed") : route.continue());
    await editor.fill("断网后保留的草稿");
    await expect(page.getByText("更改未保存", { exact: true })).toBeVisible({ timeout: 12_000 });
    await page.reload();
    await expect(editor).toHaveText("断网后保留的草稿");
    await expect(page.getByText("更改未保存", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("draft-recovered-900.png") });
    await page.unroute(target);
    await page.getByRole("button", { name: "重试", exact: true }).click();
    await expect(page.getByText("已保存", { exact: true })).toBeVisible();
    await page.reload();
    await expect(editor).toHaveText("断网后保留的草稿");
    await expect(page.getByText("更改未保存", { exact: true })).toHaveCount(0);
  } finally {
    try { await app?.close(); }
    finally {
      rmSync(profile, { recursive: true, force: true });
      await api.deleteFeatureWorkspace(ws.id);
    }
  }
});
