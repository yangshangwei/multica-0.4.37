import { chromium, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const dir = import.meta.dirname;
const { url } = JSON.parse(await readFile(path.join(dir, 'runtime.json'), 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.goto(url);
  const handle = page.getByRole('button', { name: 'Reorder Review the sidebar navigation and keyboard access across every supported layout', exact: true });
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 15, { steps: 3 });
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-4']));
  await expect(page.getByRole('link', { name: 'November delivery', exact: true })).toHaveCount(0);
  await page.mouse.move(600, 600); await page.mouse.up();
  expect(await page.evaluate(() => window.__sidebarFixture.calls.filter((call) => call.method === 'reorderPins'))).toEqual([]);
  await page.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-3', 'pin-4']));
  await expect(page.getByRole('link', { name: 'November delivery', exact: true })).toBeVisible();
  // The sensor must accept a later gesture and its ordinary cancellation.
  const nextBox = await handle.boundingBox();
  await page.mouse.move(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2);
  await page.mouse.down(); await page.mouse.move(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2 + 15, { steps: 3 });
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape'); await page.mouse.up();
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
  const report = { passed: true, method: 'Chromium real mouse drag; synthetic window blur; no OS focus switch', checks: ['blur cancels active sensor', 'Query updates render immediately', 'late pointerup does not reorder', 'subsequent drag and Escape work'], errors };
  await writeFile(path.join(dir, 'round-1', 'blur-confirmation.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally { await browser.close(); }
