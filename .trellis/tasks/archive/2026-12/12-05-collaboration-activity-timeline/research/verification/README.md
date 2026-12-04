# Activity timeline browser evidence

## Verified surface

The preview imports the actual `CollaborationActivity`, its real `ApiClient` schema and protected Query path, the shared `Dialog` primitives, and the full Desktop Tailwind styles/tokens/skins. Synthetic, read-only fetch responses supply the nine illustrated events plus one older-page event. The fixture reproduces the real auxiliary drawer's 44rem width, flex-column layout, retained mounting and internal scroll container. Its heading/navigation are fixture chrome.

This is component and drawer-geometry verification. It does **not** establish full production app routing, backend persistence, production Electron Main/preload or OS pointer hit-testing. Comment navigation verifies the exact path delivered to the shared navigation adapter.

## Replay

From this checkout, run `node <this-directory>/preview-server.mjs`, then in another process `node <this-directory>/verify.cjs`. The fixture listens only on `127.0.0.1:55539`. Scripts discover the repository by walking to the `multica` root package, so they continue working after task archival. Existing dependencies are used; no package installation is required.

The final successful run checks:

- Chinese paper and dark paper at a 704px drawer; English graphite.
- 390px coarse-pointer window with long names, multi-paragraph Markdown and unbroken notes; no horizontal overflow, all filter targets at least 44px.
- Actual Electron 39 window at 1180px and native `setContentSize(430, 900)`, including `webContents.capturePage()` compositor images. This uses an isolated temporary profile and a minimal native fixture, not production Main/preload.
- Filter counts, keyboard activation, newest/oldest order, older pagination, full timestamp accessibility, exact comment destination, and selected filter retention across drawer close/reopen.
- Bottom pagination reachable in every inspected viewport. Browser page errors: zero.

`browser-results.json` records geometry, assertions and the product-source SHA-256 hashes. `paper-wide.png` is the cropped drawer image suitable for the user-facing result. Native captures have the `-native.png` suffix.

## Setup and cleanup

An initial production allocation attempt used `make up C=api,web ARGS="--name activity-timeline --ephemeral --web-mode production"`. It registered task-owned slot493 (API18573, Web13493, database `multica_multica_0_4_37_493`) but exited before any service started because `psql` was not on PATH. `/opt/homebrew/opt/libpq/bin/psql` is installed. The launcher always performs unrelated expired-allocation collection, so a production retry was avoided and verification used the scoped component fixture.

The initial command's automatic collection attempted the already-stopped, expired agent allocation `sidebar-favorites`, removed its profile/workspaces/Desktop userData, but retained its manifest after the missing-psql failure. No human `main-preview` process was adopted or stopped, and no further cleanup of the other allocation was attempted.

The task-owned allocation was removed successfully with `PATH="/opt/homebrew/opt/libpq/bin:$PATH" make destroy ARGS="activity-timeline --yes"`. Slot493 was released. The final preview server was stopped; port55539 had no listener afterward. Electron closed and its temporary profile was removed by the verifier.

One fixture-only first-run assertion failed because its initial `DialogContent` omitted the production `keepMounted` prop. Adding that existing production behavior made the complete replay pass. No product change was made to accommodate the fixture. A first Vite startup also needed the UI package's `i18n-types` export alias; the replay configuration includes it.
