import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
const dir = import.meta.dirname;
const { url } = JSON.parse(await readFile(path.join(dir, 'runtime.json'), 'utf8'));
const out = path.join(dir, process.argv[2] ?? 'round-1');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const remaining = process.argv.includes('--remaining');
const fresh = { method: 'Compiled real AppSidebar and providers, synthetic in-memory API; Chromium mouse/keyboard and synthesized touch; no live server/account or Electron Main', cases: [], interactions: [], errors: [] };
const result = remaining ? JSON.parse(await readFile(path.join(out, 'results.json'), 'utf8')) : fresh;
delete result.failure;
const englishTitle = 'Review the sidebar navigation and keyboard access across every supported layout';
async function open(name, width, height, params = '', touch = false) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', (error) => result.errors.push({ name, error: error.message }));
  page.on('console', (message) => { if (message.type() === 'error') result.errors.push({ name, error: message.text() }); });
  await page.goto(`${url}/?${params}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { page, context };
}
async function capture(page, name) {
  await settled(page);
  if (!await access(path.join(out, `${name}.png`)).then(() => true, () => false)) await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled' });
  const metrics = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
    sidebar: [...document.querySelectorAll('[data-slot="sidebar"]')].map((el) => { const r = el.getBoundingClientRect(); return { state: el.getAttribute('data-state'), mobile: el.getAttribute('data-mobile'), width: r.width, height: r.height }; }) }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
  result.cases.push({ name, ...metrics });
}
async function settled(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a.playState === 'running' || a.pending) && a.effect?.getComputedTiming().endTime !== Infinity).length)).toBe(0);
}
async function closeMenus(page) { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
try {
  if (!remaining) {
  const { page, context } = await open('desktop', 1440, 960);
  const nav = page.getByRole('navigation', { name: 'Application navigation' });
  await expect(nav.getByRole('link', { name: englishTitle, exact: true })).toBeVisible();
  await capture(page, 'desktop-en-light');
  const trigger = page.locator('[data-slot="sidebar-trigger"]:visible');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const rail = page.getByRole('separator', { name: 'Resize sidebar' });
  await rail.focus();
  await page.keyboard.press('ArrowRight');
  await expect(rail).toHaveAttribute('aria-valuenow', '266');
  await page.keyboard.press('Home');
  await expect(rail).toHaveAttribute('aria-valuenow', '200');
  await page.keyboard.press('End');
  await expect(rail).toHaveAttribute('aria-valuenow', '360');
  result.interactions.push('Keyboard resize ArrowRight/Home/End exposes bounded values');
  await page.keyboard.press('Home'); await capture(page, 'desktop-en-200-long-labels');
  await nav.getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sidebar width', exact: true }).hover();
  await page.getByRole('menuitemradio', { name: '300 pixels' }).click();
  await expect(rail).toHaveAttribute('aria-valuenow', '300');
  expect(await page.evaluate(() => localStorage.getItem('sidebar_width'))).toBe('300');
  result.interactions.push('Click width preset persists 300px');

  const actions = nav.getByRole('button', { name: `Actions for ${englishTitle}`, exact: true });
  await actions.focus(); await page.keyboard.press('Enter');
  await capture(page, 'desktop-pin-actions');
  await page.getByRole('menuitem', { name: 'Move down', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__sidebarFixture.state().pins)).toEqual(['pin-2', 'pin-1', 'pin-3', 'pin-4']);
  result.interactions.push('Keyboard opens sibling actions; Move down reorders without navigating');
  expect(await page.evaluate(() => window.__sidebarFixture.calls.filter((call) => call.method === 'navigate').length)).toBe(0);
  const handle = nav.getByRole('button', { name: `Reorder ${englishTitle}`, exact: true });
  await handle.focus(); await page.keyboard.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-4']));
  await page.keyboard.press('Escape');
  await expect(nav.getByRole('link', { name: 'November delivery', exact: true })).toHaveCount(0);
  await page.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-3', 'pin-4']));
  await expect(nav.getByRole('link', { name: 'November delivery', exact: true })).toBeVisible();
  result.interactions.push('Keyboard drag cancel adopts query updates and later updates still render');
  await page.evaluate(() => window.__sidebarFixture.fail('issue-1', 500));
  await expect(nav.getByRole('link', { name: englishTitle, exact: true })).toBeVisible();
  await page.evaluate(() => window.__sidebarFixture.fail('issue-2', 500, true));
  const retry = nav.getByRole('button', { name: 'Retry loading pinned item', exact: true });
  await expect(retry).toBeVisible();
  await capture(page, 'desktop-pin-retry');
  await page.evaluate(() => window.__sidebarFixture.recover('issue-2'));
  await retry.click();
  await expect(nav.getByRole('link', { name: 'Confirm release checklist', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Confirm release checklist', exact: true })).toBeFocused();
  await page.evaluate(() => window.__sidebarFixture.fail('issue-2', 500, true));
  await expect(retry).toBeVisible();
  await trigger.focus();
  await page.evaluate(async () => { window.__sidebarFixture.recover('issue-2'); await window.__sidebarFixture.refetch('issue-2'); });
  await expect(nav.getByRole('link', { name: 'Confirm release checklist', exact: true })).toBeVisible();
  await expect(trigger).toBeFocused();
  result.interactions.push('Cached transient error retains link; cold error retry recovers');
  await page.evaluate(() => window.__sidebarFixture.fail('issue-1', 403));
  await expect(nav.getByRole('link', { name: englishTitle, exact: true })).toHaveCount(0);
  result.interactions.push('Denied pin detail does not expose stale link');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await capture(page, 'desktop-en-collapsed');
  const collapsedHelp = nav.getByRole('button', { name: 'Help', exact: true });
  await collapsedHelp.focus(); await page.keyboard.press('Enter');
  const widthItem = page.getByRole('menuitem', { name: 'Sidebar width', exact: true });
  await widthItem.focus(); await page.keyboard.press('ArrowRight');
  const widthPreset = page.getByRole('menuitemradio', { name: '300 pixels' });
  await widthPreset.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('separator', { name: 'Resize sidebar' })).toHaveAttribute('aria-valuenow', '300');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(collapsedHelp).toBeFocused();
  result.interactions.push('Collapsed Help keyboard width selection expands sidebar and preserves Help focus');
  await context.close();

  for (const [name, params] of [['desktop-zh-light', 'lang=zh-Hans'], ['desktop-en-dark', 'theme=dark']]) {
    const visual = await open(name, 1440, 960, params);
    await capture(visual.page, name); await visual.context.close();
  }
  }
  const narrow = await open('mobile-touch', 390, 844, 'lang=zh-Hans', true);
  const mobile = narrow.page;
  const opener = mobile.locator('[data-slot="sidebar-trigger"]:visible');
  await opener.tap();
  const sheet = mobile.locator('[data-slot="sidebar"][data-mobile="true"]');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: '关闭左侧边栏', exact: true })).toBeVisible();
  await capture(mobile, 'mobile-zh-touch');
  await sheet.getByRole('button', { name: '切换工作空间', exact: true }).tap();
  const workspaceItem = mobile.getByRole('menuitem').filter({ hasText: '产品交付与跨团队协作工作空间' });
  await settled(mobile);
  await expect.poll(async () => (await workspaceItem.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  result.interactions.push('Synthesized touch opens workspace menu; item is at least 44px');
  await mobile.keyboard.press('Escape');
  await sheet.getByRole('button', { name: '关闭左侧边栏', exact: true }).tap();
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
  result.interactions.push('Localized compact close dismisses and restores opener focus');
  await narrow.context.close();
  for (const [name, width, height, params] of [['mobile-en-dark-320', 320, 740, 'theme=dark'], ['coarse-en-short-1100', 1100, 650, '']]) {
    const variant = await open(name, width, height, params, true);
    const p = variant.page;
    if (width < 1024) await p.locator('[data-slot="sidebar-trigger"]:visible').tap();
    else if (await p.locator('[data-slot="sidebar"][data-state="collapsed"]').count()) await p.locator('[data-slot="sidebar-trigger"]:visible').tap();
    await capture(p, name);
    const navigation = p.getByRole('navigation', { name: 'Application navigation' });
    for (const label of ['Switch workspace', 'Help', 'Alex Yang']) {
      const control = navigation.getByRole('button', { name: label, exact: true });
      await control.scrollIntoViewIfNeeded(); await control.tap();
      const entries = p.locator('[role="menu"] [role="menuitem"]:visible');
      await expect(entries.first()).toBeVisible();
      await settled(p);
      await expect.poll(() => entries.evaluateAll((elements) => Math.min(...elements.map((el) => el.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
      const sizes = await entries.evaluateAll((elements) => elements.map((el) => ({ text: el.textContent, height: el.getBoundingClientRect().height })));
      expect(sizes.every((entry) => entry.height >= 44)).toBe(true);
      result.interactions.push({ name, menu: label, sizes });
      await p.keyboard.press('Escape');
    }
    if (width === 1100) {
      const drag = navigation.getByRole('button', { name: `Reorder ${englishTitle}`, exact: true });
      await drag.scrollIntoViewIfNeeded();
      const box = await drag.boundingBox();
      const cdp = await p.context().newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width/2, y: box.y + box.height/2 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width/2, y: box.y + box.height/2 + 12 }] });
      await expect(drag).toHaveAttribute('aria-pressed', 'true');
      await p.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-4']));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await expect(navigation.getByRole('link', { name: 'November delivery', exact: true })).toHaveCount(0);
      await p.evaluate(() => window.__sidebarFixture.publishPins(['pin-1', 'pin-2', 'pin-3', 'pin-4']));
      await expect(navigation.getByRole('link', { name: 'November delivery', exact: true })).toBeVisible();
      const handleBox = await drag.boundingBox();
      const second = navigation.getByRole('button', { name: 'Reorder Confirm release checklist', exact: true });
      const secondBox = await second.boundingBox();
      const x = handleBox.x + handleBox.width / 2;
      const y = handleBox.y + handleBox.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 12 }] });
      await expect(drag).toHaveAttribute('aria-pressed', 'true');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: secondBox.y + secondBox.height / 2 + 8 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(() => p.evaluate(() => window.__sidebarFixture.state().pins)).toEqual(['pin-2', 'pin-1', 'pin-3', 'pin-4']);
      const scroll = p.locator('[data-slot="sidebar-content"]');
      const plain = navigation.getByRole('link', { name: englishTitle, exact: true });
      await plain.scrollIntoViewIfNeeded();
      const before = await scroll.evaluate((el) => el.scrollTop);
      const plainBox = await plain.boundingBox();
      const sx = plainBox.x + plainBox.width / 2;
      const sy = plainBox.y + plainBox.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
      for (const delta of [20, 40, 65, 90]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - delta }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(before);
      await expect(drag).not.toHaveAttribute('aria-pressed', 'true');
      await cdp.detach();
      result.interactions.push('Chromium synthesized touch drag cancels/reorders; ordinary link swipe scrolls without starting drag');
    }
    await variant.context.close();
  }
  expect(result.errors).toEqual([]);
} catch (error) {
  result.failure = String(error);
  for (const context of browser.contexts()) for (const page of context.pages()) {
    await page.screenshot({ path: path.join(out, 'failure.png'), animations: 'disabled' }).catch(() => {});
    await writeFile(path.join(out, 'failure-dom.txt'), await page.locator('body').innerText().catch(() => 'unavailable'));
  }
  throw error;
} finally {
  await writeFile(path.join(out, 'results.json'), JSON.stringify(result, null, 2));
  await browser.close();
}
console.log(JSON.stringify(result, null, 2));
