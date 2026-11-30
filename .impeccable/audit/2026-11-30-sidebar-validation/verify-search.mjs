import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dir = import.meta.dirname;
const { url } = JSON.parse(await readFile(path.join(dir, 'runtime.json'), 'utf8'));
const out = path.join(dir, 'search-placement');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { method: 'Real shared AppSidebar, SearchTrigger, SearchCommand and compiled CSS; synthetic in-memory API; Chromium keyboard and synthesized touch', cases: [], interactions: [], errors: [] };
let activePage;
async function settled(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a.playState === 'running' || a.pending) && a.effect?.getComputedTiming().endTime !== Infinity).length)).toBe(0);
}
async function open(name, width, height, params = '', touch = false, motion = 'reduce') {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: motion });
  const page = await context.newPage(); activePage = page;
  page.on('pageerror', (e) => report.errors.push({ name, error: e.message }));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push({ name, error: m.text() }); });
  await page.goto(`${url}/?search&${params}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return { page, context };
}
async function capture(page, name) {
  await settled(page);
  const metrics = await page.evaluate(() => ({ viewport: { width: innerWidth, height: innerHeight }, scrollWidth: document.documentElement.scrollWidth,
    content: [...document.querySelectorAll('[data-slot="sidebar-content"]')].map((el) => ({ height: el.clientHeight, scrollHeight: el.scrollHeight })),
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport.width);
  await page.screenshot({ path: path.join(out, `${name}.png`), animations: 'disabled' });
  report.cases.push({ name, ...metrics });
}
function controls(page, chinese = false) {
  const nav = page.getByRole('navigation', { name: chinese ? '应用导航' : 'Application navigation' });
  return { nav,
    picker: nav.getByRole('button', { name: chinese ? '切换工作空间' : 'Switch workspace', exact: true }),
    search: nav.getByRole('button', { name: chinese ? /^搜索/ : /^Search/ }),
    create: nav.getByRole('button', { name: chinese ? '新建任务' : 'New Issue', exact: true }),
  };
}
async function checkOrder(page, chinese = false, fixed = true) {
  const { picker, search, create } = controls(page, chinese);
  for (const control of [picker, search, create]) await expect(control).toBeVisible();
  const boxes = await Promise.all([picker, search, create].map((l) => l.boundingBox()));
  expect(boxes[0].y + boxes[0].height).toBeLessThanOrEqual(boxes[1].y + 1);
  expect(boxes[1].y + boxes[1].height).toBeLessThanOrEqual(boxes[2].y + 1);
  for (const control of [picker, search, create]) {
    expect(await control.evaluate((el) => !!el.closest('[data-slot="sidebar-content"]'))).toBe(!fixed);
  }
  return boxes;
}
async function searchFocus(page, chinese = false, touch = false) {
  const { search } = controls(page, chinese);
  if (touch) await search.tap(); else { await search.focus(); await page.keyboard.press('Enter'); }
  const input = page.getByRole('combobox');
  await expect(input).toBeVisible();
  await settled(page);
  await expect(input).toBeFocused();
  await input.fill('navigation');
  await expect.poll(() => page.evaluate(() => window.__sidebarFixture.calls.some((call) => call.method === 'searchIssues' && call.data === 'navigation'))).toBe(true);
  await expect(input).toBeFocused();
  return input;
}
try {
  const wide = await open('desktop-en', 1440, 900);
  await checkOrder(wide.page);
  await capture(wide.page, 'desktop-en');
  const { search } = controls(wide.page);
  const before = await search.boundingBox();
  await wide.page.locator('[data-slot="sidebar-content"]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  expect((await search.boundingBox()).y).toBe(before.y);
  await wide.page.locator('[data-slot="sidebar-content"]').evaluate((el) => { el.scrollTop = 0; });
  await searchFocus(wide.page);
  await wide.page.keyboard.press('Escape');
  await expect(wide.page.getByRole('combobox')).toBeHidden();
  const rail = wide.page.getByRole('separator', { name: 'Resize sidebar' });
  await rail.focus(); await wide.page.keyboard.press('Home');
  await checkOrder(wide.page); await capture(wide.page, 'desktop-200');
  report.interactions.push('Desktop picker/search/create ordered outside scrolling directory; keyboard search opens real input; search uses synthetic API; 200px controls fit');
  await wide.context.close();

  const collapsed = await open('collapsed-zh-dark', 1440, 900, 'collapsed&lang=zh-Hans&theme=dark');
  await checkOrder(collapsed.page, true);
  const icon = controls(collapsed.page, true).search;
  expect(await icon.locator('[data-slot="shortcut-keycaps"]').count()).toBe(0);
  const iconBox = await icon.boundingBox();
  expect(iconBox.width).toBeLessThanOrEqual(44);
  await icon.hover();
  await expect(collapsed.page.locator('[data-slot="tooltip-content"]:visible')).toContainText('搜索');
  await capture(collapsed.page, 'collapsed-zh-dark');
  await searchFocus(collapsed.page, true);
  await collapsed.page.keyboard.press('Escape');
  report.interactions.push('Collapsed rail retains localized named search icon and shortcut tooltip; keyboard Enter opens focused palette');
  await collapsed.context.close();

  for (const [name, width, height, chinese, dark] of [['compact-zh', 390, 844, true, false], ['compact-dark-short', 320, 480, false, true]]) {
    const mobile = await open(name, width, height, `${chinese ? 'lang=zh-Hans&' : ''}${dark ? 'theme=dark' : ''}`, true, 'no-preference');
    const opener = mobile.page.locator('[data-slot="sidebar-trigger"]:visible');
    await opener.tap();
    const sheet = mobile.page.locator('[data-slot="sidebar"][data-mobile="true"]');
    await expect(sheet).toBeVisible();
    await checkOrder(mobile.page, chinese, false);
    expect((await controls(mobile.page, chinese).search.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const scroller = sheet.locator('[data-slot="sidebar-content"]');
    expect(await scroller.evaluate((el) => el.clientHeight)).toBeGreaterThan(80);
    await capture(mobile.page, name);
    await searchFocus(mobile.page, chinese, true);
    await expect(sheet).toBeHidden();
    await capture(mobile.page, `${name}-search`);
    await mobile.page.keyboard.press('Escape');
    await expect(mobile.page.getByRole('combobox')).toBeHidden();
    await opener.tap();
    await searchFocus(mobile.page, chinese, true);
    await expect(sheet).toBeHidden();
    report.interactions.push(`${name}: 44px touch search; compact shared scroller remains usable; touch closes actual Sheet and focuses SearchCommand after exit animation; repeat opening works`);
    await mobile.context.close();
  }
  const short = await open('desktop-short-coarse', 1100, 500, '', true);
  await checkOrder(short.page);
  const scroller = short.page.locator('[data-slot="sidebar-content"]');
  expect(await scroller.evaluate((el) => el.clientHeight)).toBeGreaterThan(80);
  const fixedTop = (await controls(short.page).search.boundingBox()).y;
  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await controls(short.page).search.boundingBox()).y).toBe(fixedTop);
  await capture(short.page, 'desktop-short-coarse');
  report.interactions.push('500px desktop coarse layout retains a nonzero scrollport and fixed search while the navigation scrolls');
  await short.context.close();
  expect(report.errors).toEqual([]);
  report.passed = true;
} catch (error) {
  report.passed = false; report.failure = String(error);
  if (activePage && !activePage.isClosed()) await activePage.screenshot({ path: path.join(out, 'failure.png') });
  process.exitCode = 1;
} finally {
  await writeFile(path.join(out, 'results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  await browser.close();
}
