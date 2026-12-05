# Research: Electron read-interception status loss

- Query: Explain native `route.fetch` / `route.fulfill` status 0 and prove a working fault-injection transport while retaining the native request guard.
- Scope: disposable Electron app, task-owned temporary profiles, two random localhost HTTP listeners; no product service or user profile.
- Date: 2026-12-06, Asia/Shanghai

## Findings

**A global Electron `session.defaultSession.webRequest.onBeforeSendHeaders` hook is the decisive condition in this minimal reproduction.** With the hook installed, all Playwright `route.fulfill` responses report status **0**, including literal JSON 200, literal 503, prefetched JSON, `route.fetch()` original response, JSON subset and sanitized headers. Removing the hook makes all variants report their intended statuses. Therefore `route.fetch()` is not a necessary cause, and prefetching the same JSON before `fulfill` does not fix this native transport issue.

**Working transport proved:** retain the exact global hook and use `route.continue({url: ownedHttpFixtureUrl})` to a real local HTTP responder. Both subset JSON **200** and synthetic **503** preserve their actual status and readable body in the renderer and Playwright. This passes for same-origin and cross-origin original request URLs.

The product fixture's hook is at `e2e/fixtures/collaboration-account-electron.mjs`, `session.defaultSession.webRequest.onBeforeSendHeaders`, and calls `callback({cancel: ...})`. The probe reproduces its allowed-loopback path with `callback({cancel:false})`. Web preferences mirror relevant production values: `sandbox:true`, `webSecurity:false`. A third hook mode explicitly echoes `requestHeaders`; it still produces the same `fulfill` status loss.

### Executed matrix

60 bounded requests: 3 hook modes × 2 origin relations × 10 transport variants.

| Transport | No native hook | `callback({cancel:false})` | Hook also echoes request headers |
| --- | --- | --- | --- |
| `route.continue()` to original real endpoint | 200 | 200 | 200 |
| `route.fulfill({status:503,json})` | 503 | **0** | **0** |
| `route.fulfill({status:200,json})` | 200 | **0** | **0** |
| `route.fetch` then original response fulfill | 200 | **0** | **0** |
| `route.fetch` then JSON fulfill | 200 | **0** | **0** |
| `route.fetch` then subset JSON fulfill | 200 | **0** | **0** |
| Same, remove length/encoding/transfer headers | 200 | **0** | **0** |
| Node prefetch, then literal JSON fulfill | 200 | **0** | **0** |
| `route.continue({url: real fixture subset endpoint})` | 200 | **200** | **200** |
| `route.continue({url: real fixture failure endpoint})` | 503 | **503** | **503** |

Results were identical for same-origin and cross-origin original requests. **No `requestfailed` event occurred** in this minimal matrix. The status-0 response still had its JSON body. Therefore a product error display may be the API wrapper rejecting `response.ok === false`, not a Chromium failed-request event. Retain both status/body observations and `requestfailed.errorText`; do not invent an `ERR_FAILED` cause absent from the observation.

An additional full run sent synthetic `Authorization: Bearer disposable-probe-only` and `X-Workspace-ID` headers with `credentials:"include"`. All 12 proxy-continuation cases still preserved their actual 200/503 status. The responder received GET and authorization, with **no Origin header and no OPTIONS preflight** under `webSecurity:false`. Evidence records only `hasAuthorization:true`, not credential values. Use the configured renderer origin for ACAO in the product helper; optionally handle OPTIONS204 with allowed GET/Authorization/Content-Type/X-Workspace-ID for robustness, but that branch was not required or exercised by this native probe.

### Minimal integration recipe

Use the existing real API snapshot and production schema validation before and after constructing any subset. This transport helper does not waive response schema correctness or permit invented domain data.

```ts
const server = createServer((request, response) => {
  // Accept only the task-owned scenario paths; never log authorization/cookies.
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Access-Control-Allow-Origin", request.headers.origin ?? "*");
  response.setHeader("Access-Control-Allow-Credentials", "true");
  response.statusCode = scenario.status; // actual 200 or 503
  response.end(JSON.stringify(scenario.body));
});
await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/scenario`;
const handler = (route: Route) => route.continue({ url: endpoint });
await page.route(exactOriginalReadUrl, handler);
try {
  // Trigger original product read; assert response status AND rendered behavior.
  // Real task API resumes when this one scoped interception is removed.
} finally {
  await page.unroute(exactOriginalReadUrl, handler);
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
```

The actual probe uses two independently owned HTTP origins and rewrites only the target read URL. `http → http` on a different loopback port works with the existing hook. Keep the guard intact. Do not substitute a second product API, mutate the database or modify native security to make fault injection pass. One responder per native journey with explicit finite scenario paths can serve the three needed metadata fault conditions; disable/unroute each case before normal retries.

### Files and exact evidence

- `research/native-read-interception-probe.main.cjs`: temporary Electron main entry, native request-hook modes, sandboxed renderer.
- `research/native-read-interception-probe.mjs`: executable 60-case harness with random HTTP ports, temporary profiles, fetch timeout, `requestfailed` and response collection.
- `research/native-read-interception-probe.json`: all response/status/body/header observations, nonsecret responder request metadata from the header-bearing run and `cleanedUp:true`.
- `research/native-read-interception-probe.stdout`: compact per-case console receipt.

Executed command from the candidate checkout:

```bash
node .trellis/tasks/12-05-collaboration-detail-result-first/research/native-read-interception-probe.mjs
```

The actual executable is the installed checkout Electron at `apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`. All three owned app instances were closed, profiles removed and both HTTP servers closed. No product/E2E source was edited.

Related references: `apps/desktop/src/main/renderer-web-preferences.ts`, `e2e/fixtures/collaboration-account-electron.mjs`, `.trellis/spec/web/frontend/e2e-run-environment.md`.

## Caveats / Not Found

The experiment isolates the interaction but does not identify the underlying Electron/Chromium upstream implementation defect. It is sufficient to reject a route.fetch-only hypothesis and choose a proved transport. Product schema acceptance and actual attachment/history rendering still require W5 against its production build. Earlier native synthetic-503 UI failure evidence should not be described as an exact HTTP503 unless its status was independently observed; the existing hook can turn it into status0 as this probe shows.
