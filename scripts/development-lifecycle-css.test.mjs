import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { _electron as electron } from "@playwright/test";

const root = fileURLToPath(new URL("../", import.meta.url));
const desktop = createRequire(join(root, "apps/desktop/package.json"));
const tailwindPath = desktop.resolve("@tailwindcss/vite");
const { default: tailwindcss } = await import(pathToFileURL(tailwindPath).href);
const { build } = await import(pathToFileURL(createRequire(tailwindPath).resolve("vite")).href);

async function nodeColors(page) {
  return page.locator(".adlc-node").evaluateAll(nodes => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    function rgba(color) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    }
    return nodes.map(node => {
      const style = getComputedStyle(node);
      return { background: rgba(style.backgroundColor), border: rgba(style.borderTopColor) };
    });
  });
}

// Use the installed desktop engine: newer Playwright Chromium does not reproduce
// Chromium 142's color-mix interpolation bug. Linux runners need a display (Xvfb).
test("compiled lifecycle colors stay within their theme palette throughout replay", { timeout: 30_000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "multica-lifecycle-css-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const stages = ["goal", "context", "coding", "testing", "review", "delivery"];
  const graph = `<figure class="adlc-lifecycle" data-motion="complete"><ul class="adlc-graph">${stages.map(id => `<li class="adlc-node adlc-node-${id}"></li>`).join("")}</ul></figure>`;
  await writeFile(join(directory, "index.html"), `<link rel="stylesheet" href="/style.css">${graph}`);
  await writeFile(join(directory, "style.css"), [
    `@import "${resolve(dirname(desktop.resolve("tailwindcss")), "../index.css").replaceAll("\\", "/")}" source(none);`,
    ...["tokens", "base", "desktop-skins"].map(name => `@import "${join(root, `packages/ui/styles/${name}.css`).replaceAll("\\", "/")}";`),
  ].join("\n"));
  await build({
    root: directory, configFile: false, envFile: false, publicDir: false,
    plugins: [tailwindcss()], logLevel: "silent",
    build: { outDir: "dist", cssMinify: true },
  });
  const assets = join(directory, "dist/assets");
  const styles = (await readdir(assets)).filter(name => name.endsWith(".css"));
  const css = (await Promise.all(styles.map(name => readFile(join(assets, name), "utf8")))).join("\n");
  assert.ok(css.includes("adlc-node-morph"), "Exercise actual optimized lifecycle CSS");
  await writeFile(join(directory, "main.cjs"), `
    const { app, BrowserWindow } = require("electron");
    app.setPath("userData", ${JSON.stringify(join(directory, "profile"))});
    app.whenReady().then(() => new BrowserWindow({ show: false }).loadURL("about:blank"));
  `);
  const app = await electron.launch({ executablePath: desktop("electron"), args: [join(directory, "main.cjs")] });
  try {
    const page = await app.firstWindow();
    for (const skin of ["nord", "default"]) {
      for (const theme of ["light", "dark"]) {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.setContent(`<html class="${theme}" ${skin === "default" ? "" : `data-desktop-skin="${skin}"`}><style>${css}</style>${graph}</html>`);
        const finalColors = await nodeColors(page);
        for (const replay of [0, 1]) {
          await page.locator("figure").evaluate(figure => { figure.dataset.motion = "entering"; });
          const animations = await page.locator("figure").evaluate(figure => {
            const animations = figure.getAnimations({ subtree: true });
            animations.forEach(animation => { animation.pause(); animation.currentTime = 0; });
            return animations.filter(animation => animation.animationName === "adlc-node-morph").length;
          });
          assert.equal(animations, stages.length, `${skin}/${theme} replay ${replay}: every lifecycle node must animate`);
          const initialColors = await nodeColors(page);
          for (const time of [0, 1500, 2200, 2800, 3199]) {
            await page.locator("figure").evaluate((figure, time) => figure.getAnimations({ subtree: true }).forEach(animation => { animation.currentTime = time; }), time);
            const colors = await nodeColors(page);
            colors.forEach((node, index) => {
              for (const property of ["background", "border"]) {
                node[property].forEach((channel, component) => {
                  const endpoints = [initialColors[index][property][component], finalColors[index][property][component]];
                  assert.ok(channel >= Math.min(...endpoints) - 3 && channel <= Math.max(...endpoints) + 3,
                    `${skin}/${theme} replay ${replay} at ${time}ms: ${stages[index]} ${property} ${node[property]} escaped theme endpoints ${initialColors[index][property]} → ${finalColors[index][property]}`);
                });
              }
            });
          }
          await page.locator("figure").evaluate(figure => {
            // Release manually paused WAAPI handles before the next replay.
            figure.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
            figure.dataset.motion = "complete";
          });
          assert.deepEqual(await nodeColors(page), finalColors, "Completion retains the original theme palette");
        }
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.locator("figure").evaluate(figure => { figure.dataset.motion = "entering"; });
        assert.equal(await page.locator("figure").evaluate(figure => figure.getAnimations({ subtree: true }).length), 0);
        assert.deepEqual(await nodeColors(page), finalColors, "Reduced motion shows the final colors immediately");
      }
    }
  } finally {
    await app.close();
  }
});
