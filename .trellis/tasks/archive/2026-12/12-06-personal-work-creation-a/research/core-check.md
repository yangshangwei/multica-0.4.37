# Option A core boundary review — 2026-12-06

Reviewer: native `trellis-check` sub-agent `/root/core_verification`.

## Result

No defect found in the assigned Option A API/status scope. No product source or test changes were necessary in this review. Existing unrelated changes in `api/client.ts` were preserved.

## Checked contracts

- `issueStatusListOptions(wsId)` forwards the captured workspace UUID and Query AbortSignal to the actual API request. `workspaceRequestInit` overrides `X-Workspace-ID` and clears the ambient `X-Workspace-Slug`; it does not mutate the global workspace mirror.
- Status requests keep the archived catalog, existing cache key, selector, access-loss boundary and compatible empty-directory fallback. A 403 evicts only the target Query's data. Callers omitting explicit request options retain ambient workspace behavior.
- `previewIssueTrigger` sends one request and applies strict confirmation only when opted in. Missing/null/malformed arrays or counts, negative/fractional counts, count/array disagreement and malformed blocked entries throw instead of becoming a confirmed zero result.
- Valid zero/positive results and additive fields are retained. Creation preview trigger entries may have an empty issue ID. Existing optional item fields retain their previous schema compatibility.
- A single creation cannot confirm simultaneous blocked and triggered results; mixed batch results retain their separate behavior. Valid blocked details and unknown reason codes survive parsing for the view's safe presentation.
- Existing preview callers continue through their previous schema/fallback. Only the personal-work creation form currently opts into strict confirmation. Cancellation is forwarded and the option itself is not serialized into the server body.
- HTTP failures remain errors. Parsing uses the existing `parseWithFallback` boundary without a new endpoint, HTTP duplication or dependency.

## Verification

All commands ran against the current working copy and exited 0:

- `pnpm --filter @multica/core exec vitest run api/personal-work.test.ts api/issue-statuses.test.ts issue-statuses/queries.test.ts` — 3 files, 70 tests passed. Log: `core-tests.log`.
- `pnpm --filter @multica/core exec eslint api/client.ts api/schemas.ts api/personal-work.test.ts api/issue-statuses.test.ts issue-statuses/queries.ts issue-statuses/queries.test.ts` — passed. Log: `core-lint.log`.
- `pnpm --filter @multica/core typecheck` — passed. Log: `core-typecheck.log`.
- `git diff --check --` followed by the six reviewed paths — passed.

The package manager emitted an existing configuration warning about root `pnpm.onlyBuiltDependencies`/`pnpm.overrides`; it did not affect these checks. No package-manager configuration change was made.

## Limits and handoff

- This review covers API confirmation and issue-status query behavior. Views, visual acceptance, real backend and native Electron runs remain owned by the parent and the form lane.
- Agent/squad/runtime scope changes visible elsewhere in the working copy were not modified by this reviewer; preserve the existing separate coverage and parent verification.
- `.trellis/spec/server/collaboration-personal-work.md` already documents the implemented explicit workspace/AbortSignal transport and opt-in strict confirmation contracts; no additional spec change is required for this assigned scope.

## Follow-up: compiled shared-popup maximization

The parent extended this review's ownership after actual browser acceptance found
maximized dialogs outside the viewport. The shared `base.css` rule had both
`translate: none !important` and `transform: none !important`. Production CSS
optimization folded away the independent `translate` override, exposing the
normal Tailwind `-translate-x-1/2` / `-translate-y-1/2` offsets after the maximized
inset and dimensions took effect.

Fixed `packages/ui/styles/base.css` by resetting `--tw-translate-x` and
`--tw-translate-y` to `0px !important` in the maximized selector. This neutralizes
the existing Tailwind translation utilities even when the optimizer removes the
independent property. Normal popup styling and hidden-state ownership remain
unchanged. No component, global utility default or dependency was changed.

Added `scripts/popup-maximize-css.test.mjs`. It compiles the real shared styles
with the installed desktop Tailwind/Vite production pipeline, then measures
geometry in Chromium. This is a computed-layout regression, not a source-string
assertion. It covers normal centering, maximized 16px viewport gutters, restore,
and retained closed popup invisibility at 1280×900 and 375×667.

Evidence:

- Before the fix, the compiled regression failed with `{x:-608,y:-418,width:1248,height:868}` instead of `{x:16,y:16,width:1248,height:868}`. See `popup-css-before.log`.
- After the fix, `node --test scripts/popup-maximize-css.test.mjs` passed. See `popup-css-after.log`.
- Existing `common/popup-maximize.test.tsx`: 7 tests passed. See `popup-behavior-tests.log`.
- `pnpm --filter @multica/ui typecheck` and `pnpm --filter @multica/ui lint`: exited 0; lint reports three existing Hook-dependency warnings in unrelated `stepper.tsx`. See `ui-typecheck.log` and `ui-lint.log`.
- Regression script ESLint with the desktop script configuration and `node --check`: passed. See `popup-css-lint.log`.
- Scoped `git diff --check`: passed.

The CSS compiler still emits its existing warnings about the unrelated
`::highlight(...)` selectors. They do not prevent the build or geometry checks.
Parent owns the subsequent rebuilt full-form screenshots and native acceptance.
Recommended spec addition: preserve the Tailwind offset resets when changing
maximized positioning and run the compiled geometry regression; jsdom alone
cannot detect optimizer-induced layout changes.
