# Research: Actual Chromium Web 200% browser zoom

- Query: Prove an actual browser page-zoom mechanism with a disposable task-owned profile and simple local test page; determine nonpersistent context compatibility and reset.
- Scope: local isolated browser experiment only; no product service or user profile accessed.
- Date: 2026-12-06, Asia/Shanghai

## Findings

**A practical actual Chromium 200% browser zoom mechanism passed.** Use the full Chromium channel in a temporary persistent default profile; operate its native Settings Page zoom select. Existing nonpersistent contexts created from that browser inherit the profile's default zoom and still support the normal journey session API.

The successful experiment used Chromium **145.0.7632.6**, `channel: "chromium"`, `headless: true`, viewport 1440×900, a random temporary profile and a simple `127.0.0.1` HTTP page. No CSS zoom, font-size change, device scale override, or pinch emulation was used.

| Measured fact | 100% before | 200% | Reset to 100% |
| --- | --- | --- | --- |
| Browser Settings selected option | `1` | `2` | `1` |
| `innerWidth × innerHeight` | 1440×900 | 720×450 | 1440×900 |
| `outerWidth × outerHeight` | 1440×900 | 1440×900 | 1440×900 |
| `devicePixelRatio` | 1 | 2 | 1 |
| `visualViewport.scale` | 1 | 1 | 1 |
| Computed CSS font size | 16px | 16px | 16px |
| Width of fixed 200 CSS-pixel element | 200 | 200 | 200 |
| Responsive grid columns | 480px 480px 480px | 720px | 480px 480px 480px |
| Paragraph height in CSS pixels | 176 | 337.5 | 176 |

These changes occurred in both the default persistent context page and an **already-existing** page in `persistent.browser().newContext({viewport:{width:1440,height:900}})`. The increased text height and grid media-query change prove layout reflow. The unchanged CSS font and visual viewport scale distinguish this from text-only enlargement and pinch scaling.

### Screenshot and viewport evidence

A second successful run additionally proved:

- Calling `page.setViewportSize({width:1440,height:900})` **while already at zoom 2** retains actual CSS `innerWidth:720`, `innerHeight:450`, `devicePixelRatio:2` and one-column reflow.
- `page.viewportSize()` continues to report the requested 1440×900 viewport.
- `page.screenshot({scale:"css",fullPage:false})` produced an actual **1440×900 PNG**, despite the DOM CSS viewport being 720×450. Read from PNG IHDR bytes, not inferred from options.
- Immediately after the screenshot, CSS viewport, DPR, grid reflow and paragraph geometry remained unchanged. Capture did not reset zoom.
- Therefore, at this actual browser zoom, `PNG width / innerWidth === 2` for Web too. The existing `captureJourney` assertion accepting only ratio 1 for Web must be made zoom-aware. Preserve requested viewport, measured CSS viewport, browser zoom and PNG dimensions as separate facts; do not rename 1440 as the CSS viewport.

The real executable was obtained through `Browser.getBrowserCommandLine`, not inferred from a configured path:

```text
/Volumes/artisan/dev-cache/playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing
headless flag: --headless
browser version: 145.0.7632.6
```

### Minimal integration shape

```ts
const profile = await mkdtemp(join(tmpdir(), "multica-web-zoom-"));
const persistent = await chromium.launchPersistentContext(profile, {
  channel: "chromium", headless: true,
  viewport: { width: 1440, height: 900 },
});
const browser = persistent.browser()!;

// Existing openJourneySession(browser, ...) may continue to use browser.newContext.
const journeyContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const productPage = await journeyContext.newPage();
// Navigate/authenticate the task-owned production page through the existing fixture.

// Settings MUST be in the persistent DEFAULT context, not journeyContext.
const settings = await persistent.newPage();
await settings.goto("chrome://settings/appearance");
const zoom = settings.locator("select#zoomLevel");
await zoom.waitFor();
await zoom.selectOption("2");
// Assert inputValue()==="2", actual page innerWidth/DPR/reflow, focus and reachability.
// The experiment reloaded the simple test page after each setting change.
// For product tests, first observe live zoom propagation before deciding to reload;
// a reload would intentionally reset ephemeral visit state and cannot prove its retention.

try {
  // Actual product zoom capture/interaction checks, preserving compositor/geometry evidence.
} finally {
  await zoom.selectOption("1");
  // Assert restored product viewport and DPR.
  await journeyContext.close();
  await persistent.close();
  await rm(profile, { recursive: true, force: true });
}
```

The installed browser Settings UI was Chinese (`网页缩放`). The observed native select ID `zoomLevel` avoids assuming English labels. Its option values are factors (`"1"`, `"2"`) and labels are percentages (`100%`, `200%`). Playwright selectors traverse its open shadow roots.

### Failure boundaries worth retaining

1. Default `headless:true` without `channel:"chromium"` uses the headless-shell implementation here. `chrome://settings/appearance` failed with `net::ERR_INVALID_URL`. The full Chromium channel fixed that limitation without headed UI.
2. An English-only `getByText("Page zoom")` failed because this local browser uses Chinese. This was a selector mismatch, not lack of the zoom control.
3. Navigating a new incognito-context page to Settings returned `Target page, context or browser has been closed`. Do not place the Settings page inside the journey's nonpersistent context. The subsequent successful run operated Settings only in the default context and verified both zoom and reset on existing incognito content.
4. The profile-wide default affects other contexts in the same browser. Use a dedicated browser for this bounded zoom lane, or reset immediately before other cases. Do not mutate the normal suite/browser/user profile without ownership.

### Files and evidence

- `research/web-zoom-probe.mjs`: executable bounded experiment; starts a local simple-page server, creates/disposes a task-owned Chromium profile, measures default/incognito zoom and reset, writes JSON.
- `research/web-zoom-probe.json`: successful observation receipt with `passed: true`, all eight measurements, screenshot IHDR dimensions, selected option values, actual executable/browser version and `profileRemoved: true`.
- `research/web-zoom-preflight-200.png`: the simple local test page captured at actual browser 200%, 1440×900 pixels with a measured 720×450 CSS viewport.
- `research/web-zoom-probe.incognito-settings-failure.json`: earlier failed attempt proving real 200% propagation but encountering the incognito Settings limitation; retained separately rather than overwriting it as success.

Rerun from the candidate checkout:

```bash
node .trellis/tasks/12-05-collaboration-detail-result-first/research/web-zoom-probe.mjs
```

The successful run closed all owned browser contexts, stopped the local HTTP server and removed its temporary profile. It changed no production/E2E source, no service configuration and no user browser state.

Related specification: `.trellis/spec/web/frontend/e2e-run-environment.md` (actual rendered geometry and honest evidence); existing actual native zoom helper: `e2e/fixtures/collaboration-native.ts:89`.

## Caveats / Not Found

This proves the **mechanism**, not Multica's product acceptance at 200%. Main still needs to exercise the production build's long content, controls, keyboard/focus and actual detail scroll root at that zoom. The experiment reloaded its simple page after zoom/reset; live application propagation without reload is not yet asserted. The existing `captureJourney` asserts CSS `innerWidth === supplied width`, so do not call it unchanged with 1440 after native browser zoom makes the CSS viewport 720. Capture through a zoom-aware geometry path or adapt the helper explicitly; do not conceal the actual viewport.
