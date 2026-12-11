import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../", import.meta.url));
const desktop = createRequire(join(root, "apps/desktop/package.json"));
const tailwindPath = desktop.resolve("@tailwindcss/vite");
const { default: tailwindcss } = await import(pathToFileURL(tailwindPath).href);
const { build } = await import(pathToFileURL(createRequire(tailwindPath).resolve("vite")).href);

// Geometry needs optimized CSS and a layout engine: jsdom cannot catch the
// optimizer folding translate:none into transform:none beside Tailwind offsets.
test("compiled popup maximization preserves viewport gutters and restores centering", { timeout: 30_000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "multica-popup-css-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const centered = "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200px] h-[100px]";
  const composerClasses = "group/popup flex flex-col gap-4 min-h-0 group-data-[maximized=true]/popup:flex-1 gap-2.5 relative min-h-16 max-h-96 rounded-lg border bg-white pb-9 group-data-[maximized=true]/popup:max-h-none flex-1 overflow-y-auto";
  await writeFile(join(directory, "index.html"), `<link rel="stylesheet" href="/style.css"><div data-popup-size data-maximized="false" class="group/popup ${centered} flex flex-col gap-4 overflow-y-auto p-4"><div style="height:40px;flex:none">Header</div><div class="flex min-h-0 flex-col gap-4 group-data-[maximized=true]/popup:flex-1"><div style="height:44px;flex:none">Selected text</div><div class="flex min-h-0 flex-col gap-2.5 group-data-[maximized=true]/popup:flex-1"><div style="height:32px;flex:none">Question and agent</div><div class="flex min-h-0 flex-col group-data-[maximized=true]/popup:flex-1"><div id="chat-input-surface" class="relative flex min-h-16 max-h-96 flex-col rounded-lg border bg-white pb-9 group-data-[maximized=true]/popup:max-h-none group-data-[maximized=true]/popup:flex-1"><div id="chat-editor" class="flex-1 min-h-0 overflow-y-auto">Editor</div></div></div></div></div></div>`);
  await writeFile(join(directory, "style.css"), [
    `@import "${resolve(dirname(desktop.resolve("tailwindcss")), "../index.css")}" source(none);`,
    `@import "${join(root, "packages/ui/styles/tokens.css")}";`,
    `@import "${join(root, "packages/ui/styles/base.css")}";`,
    `@source inline("${centered} ${composerClasses}");`,
  ].join("\n"));
  await build({
    root: directory, configFile: false, envFile: false, publicDir: false,
    plugins: [tailwindcss()], logLevel: "silent",
    build: { outDir: "dist", cssMinify: true },
  });
  const assets = join(directory, "dist/assets");
  const styles = (await readdir(assets)).filter(name => name.endsWith(".css"));
  const css = (await Promise.all(styles.map(name => readFile(join(assets, name), "utf8")))).join("\n");
  assert.ok(css.length > 0, "The test must use actual production CSS output");
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<style>${css}</style><div data-popup-size data-maximized="false" class="group/popup ${centered} flex flex-col gap-4 overflow-y-auto p-4"><div style="height:40px;flex:none">Header</div><div class="flex min-h-0 flex-col gap-4 group-data-[maximized=true]/popup:flex-1"><div style="height:44px;flex:none">Selected text</div><div class="flex min-h-0 flex-col gap-2.5 group-data-[maximized=true]/popup:flex-1"><div style="height:32px;flex:none">Question and agent</div><div class="flex min-h-0 flex-col group-data-[maximized=true]/popup:flex-1"><div id="chat-input-surface" class="relative flex min-h-16 max-h-96 flex-col rounded-lg border bg-white pb-9 group-data-[maximized=true]/popup:max-h-none group-data-[maximized=true]/popup:flex-1"><div id="chat-editor" class="flex-1 min-h-0 overflow-y-auto">Editor</div></div></div></div></div></div>`);
  const popup = page.locator("[data-popup-size]");
  const chatInputSurface = page.locator("#chat-input-surface");
  const chatEditor = page.locator("#chat-editor");
  for (const [width, height] of [[1280, 900], [375, 667]]) {
    await page.setViewportSize({ width, height });
    const normal = await popup.boundingBox();
    assert.deepEqual(normal, { x: (width - 200) / 2, y: (height - 100) / 2, width: 200, height: 100 });
    await popup.evaluate(node => { node.dataset.maximized = "true"; });
    assert.deepEqual(await popup.boundingBox(), { x: 16, y: 16, width: width - 32, height: height - 32 });
    await popup.evaluate(node => { node.dataset.maximized = "false"; });
    assert.deepEqual(await popup.boundingBox(), normal);

    await popup.evaluate(node => {
      node.dataset.popupSizeVariant = "comfortable";
      node.dataset.maximized = "true";
    });
    const comfortable = await popup.boundingBox();
    const inputSurface = await chatInputSurface.boundingBox();
    const editor = await chatEditor.boundingBox();
    assert.ok(inputSurface.height > Math.min(384, height * 0.45), JSON.stringify({ message: "The embedded composer should grow with the maximized popup", inputSurface, comfortable }));
    assert.ok(editor.height > Math.min(300, height * 0.35), JSON.stringify({ message: "The editor should fill the expanded composer surface", editor, inputSurface }));
    const expectedWidth = Math.min(width - 32, 896);
    const expectedHeight = Math.min(height * 0.76, 672);
    assert.ok(Math.abs(comfortable.x - (width - expectedWidth) / 2) < 0.1, JSON.stringify({ comfortable, width, expectedWidth }));
    assert.ok(Math.abs(comfortable.y - (height - expectedHeight) / 2) < 0.1, JSON.stringify({ comfortable, height, expectedHeight }));
    assert.ok(Math.abs(comfortable.width - expectedWidth) < 0.1);
    assert.ok(Math.abs(comfortable.height - expectedHeight) < 0.1);
    await popup.evaluate(node => {
      node.dataset.maximized = "false";
      delete node.dataset.popupSizeVariant;
    });
    assert.deepEqual(await popup.boundingBox(), normal);
  }
  await popup.evaluate(node => { node.dataset.maximized = "true"; node.hidden = true; });
  assert.equal(await popup.isVisible(), false, "Maximization must not reveal a retained closed popup");
});
