# Sidebar interaction harness

Runs actual shared AppSidebar, SidebarProvider, Base UI, dnd-kit, Query, navigation,
localization and compiled desktop globals. Only identities/data/API are synthetic
in-memory fixtures. No real account, backend write, API token or Electron Main is
used. WSProvider receives no token and does not establish a socket.

Startup from repository root:

```sh
node .impeccable/audit/2026-11-30-sidebar-validation/server.mjs
```

Read `runtime.json` for PID and URL. Then run one combined verification pass:

```sh
node .impeccable/audit/2026-11-30-sidebar-validation/verify.mjs round-1
```

The script uses a new headless Chromium process, never the user's browser. It
records screenshots, menu dimensions, behavioral outcomes and console errors in
`round-1/`. Synthesized touch is Chromium CDP; this does not prove Safari or a
physical device. Navigation is a shallow in-memory adapter, so destinations and
sidebar state update without mounting the destination business page.

URL flags: `lang=zh-Hans`, `theme=dark`, `collapsed`.

Synthetic test hooks in the browser:

- `window.__sidebarFixture.state()` — backing pin order, API calls and failures.
- `window.__sidebarFixture.publishPins(ids)` — replace backing data and Query
  cache. IDs are `pin-1`, `pin-2`, `pin-3` (project), `pin-4` (view).
- `await window.__sidebarFixture.fail(id, status=500, cold=false)` — fail and
  refetch a detail. IDs `issue-1`, `issue-2`, `project-1`, `view-1`.
- `window.__sidebarFixture.recover(id)` — allow the next retry.
- `await window.__sidebarFixture.refetch(id)` — invalidate that detail.

Stop the PID in runtime.json once review is complete. The server writes its
stopped status on SIGTERM/SIGINT.

## Recorded result

`round-1/results.json` is the successful complete matrix: 10 layout/state captures,
zero console/page errors, no horizontal viewport overflow, keyboard width and
menu actions, recovery and focus ownership, collapsed-width Help focus,
localized compact dismissal, and 44px compact/coarse menu measurements.

The Chromium CDP touch path asserts actual active drag state before testing
cancellation; it then completes a touch reorder and verifies that swiping an
ordinary pin link scrolls the sidebar without starting drag.

`round-1/blur-probe.json` retains the original focus-loss defect evidence.
`round-1/blur-confirmation.json` records the targeted fix confirmation: active
mouse drag is cancelled by a synthetic window blur, cache changes render, a late
outside pointerup does not reorder, and a subsequent drag/Escape remains usable.
This uses a synthetic blur event rather than an actual operating-system focus
switch. Run it independently with `node .../verify-blur.mjs` after starting the
fixture.

The first measurement attempt sampled the menu scale-in at 41.8px; after waiting
for settled geometry the actual targets are exactly44px. A separate temporary
Vite HMR context issue occurred while product source changed, resolved with a
fresh server/module graph. The final result JSON is from a clean successful run;
old failure screenshots are diagnostic artifacts, not the final verdict.

Server shutdown and fixture-only cache deletion are recorded in `cleanup.json`.
No real backend writes, external accounts, OS screen-reader checks, Safari or
packaged Electron Main checks were performed.

## Search placement follow-up

The `?search` fixture flag mounts the actual `SearchTrigger` and `SearchCommand`;
the original pin/resize fixture remains available without that flag. Run the
focused search verification after starting the server:

```sh
node .impeccable/audit/2026-11-30-sidebar-validation/verify-search.mjs
```

`search-placement/results.json` records eight captures and successful desktop,
icon-rail, compact and short-window checks. It verifies picker → search → create
order, desktop fixed controls while the directory scrolls, a localized icon-rail
tooltip, and compact touch opening the real search input after the Sheet exit
animation. Repeated compact opens retain focus. The search API is in-memory and
records calls; destinations still use the shallow navigation adapter.

The first script used `getByRole('tooltip')`, but Base UI's popup in this setup
was visible without that role. The script now inspects the actual visible
`data-slot="tooltip-content"`; `failure.png` is the retained selector diagnostic,
not a product failure. The final `results.json` passed without console/page
errors. `search-placement/cleanup.json` records final process/cache cleanup.
