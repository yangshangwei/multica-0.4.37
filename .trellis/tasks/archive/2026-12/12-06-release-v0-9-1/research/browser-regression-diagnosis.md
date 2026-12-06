# Browser regression diagnosis and fixture synchronization

Candidate product: `ac18b69561b9485aeaa62ca035c8db8489500602`, production Web and actual Electron renderer/preload from the clean release worktree. Only test source in the original checkout was edited. No product source, schema, deployment configuration, runtime services, or clean-worktree sources were changed by this lane.

## Evidence and root causes

- Original participant run passed native, invitation/recovery, and source-edit journeys but failed the Web matrix. Its first desktop-width sample moved description and delivery by42px after opening the roster. The existing four equal coordinate samples did not prove asynchronous detail queries had completed.
- The diagnostic reproduced a96px change at320px **before opening the roster**. The initial document contained `Discussion is not fully available; the unresolved count is unknown.`; the successful comments read removed that notice. The description and delivery sections then remained exactly stationary when the roster opened at1360,390 and320px. The heading-only startup also raced the genuine initial issue read; the narrow screenshot showed the correct heading after its five-second assertion had expired.
- Conversion's initial heading is read from the authorized description-material response, not the already visible options metadata. Initial failed API logs show option reads taking several seconds and material reads canceled when the test tore down. The diagnostic observed options and all four material requests returning200, valid description/source/issue/title, and the title appearing about1s after the dialog. There was no evidence of a broken product data/schema contract.
- A subsequent run reached the new narrow geometry assertion and sampled x=-46.109375 while the dialog was resizing. Waiting for finite browser animations/fonts/paint using the existing helper then preserved the unchanged viewport bounds and split/stack assertions.
- Workflow success intentionally awaits its current issue refresh in Core `operation.ts` before the Views mutation dismisses the form. The original failure screenshot showed the form still `Waiting for the server...` with the committed write already received. A response-only assertion began its five-second DOM budget before this required read completed.

## Changes

1. `e2e/fixtures/collaboration-participants.ts`: observe the exact authorized initial issue200 before the existing heading assertion.
2. `e2e/collaboration-participants.spec.ts`: the roster matrix observes the actual empty comments response and rendered empty-comments state before its existing coordinate-settling loop. It still requires no participant read before opening, 20 real rows, <=1px open/close shifts, all contrast/touch/focus checks, and all12 locale/theme/size combinations.
3. `e2e/fixtures/collaboration-conversion.ts`: observe and parse the exact description material, asserting source/issue/title before the existing summary assertion; observe/parse actual preparation GET before its next-step assertion; reuse finite-animation paint settling before resize geometry sampling.
4. `e2e/fixtures/collaboration-detail-journey.ts`: observe a200 issue re-read initiated after submission, parse its normal schema/identity, then assert form disappearance. Only exact canceled-request body reads may be bypassed in this observer; malformed responses and other transport errors still fail. Receipt/input/version/idempotency/authentication assertions are unchanged.

Case timeouts, geometry tolerances, write paths, request bodies, recovery rules, and business assertions were not relaxed. The normal bounded Playwright network wait and separate unchanged DOM assertion represent different completion boundaries.

## Fresh verification

- `browser-diagnostic-02`:2/2 diagnostic probes passed; requests, timings, before/open geometry and screenshots retained privately.
- `browser-repair-03`: participant Web matrix and Web iteration creation passed. The first conversion case exposed the resize sampling failure, which was retained rather than counted passed.
- `browser-repair-04`:2/2 passed after the final changes: Web iteration conversion including wide/narrow dialog, identity/commitment and formal self completion; native Desktop triage with unplanned/planned iteration, external handler delivery and creator acceptance.
- Targeted E2E TypeScript check passed using `research/browser-repairs-tsconfig.json`; log `research/browser-repairs-typecheck.log`.
- `git diff --check` passed for all four modified test files.

Executable test source was loaded from the original checkout against immutable built product endpoints, so these are diagnostic/focused verification results rather than the final clean-candidate full-suite receipt. Parent owns syncing the reviewed changes and rerunning the full release gates.

Logs: original `dist/release-build/v0.9.1/browser-diagnostics/{diagnostic-01,diagnostic-02,repair-03,repair-04}.log`. The first diagnostic attempt failed test discovery because it mixed two installed Playwright module copies; the corrected runner used the original checkout's exact CLI and fixtures with the clean runtime environment. It failed before fixture writes. Runtime evidence remains under the task-private `/private/tmp/multica-release-091-VJwOQBkD/results/` directories; do not copy raw session material into public release assets.

## Remaining verification

Full nine-case conversion acceptance, including the exact original-result recovery and native second-Server round trip, remains with the parent. The failed recovery case's one-time visibility check may race restoration; preserve its evidence and investigate if it reproduces. No speculative change was made there. Run the full four participant cases after sync. The primary browser runtime was returned to the parent after `browser-repair-04`; no diagnostic browser remains running.
