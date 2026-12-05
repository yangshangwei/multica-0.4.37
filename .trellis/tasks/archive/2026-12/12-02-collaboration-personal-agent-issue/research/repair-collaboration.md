# Collaboration browser repairs

## Change boundary

This lane owns the four collaboration mention-selector failures and the Desktop
recorded-child relation failure from the original full browser run. Existing
business assertions, product authority and retired execution boundaries stay
intact. The initial edit is confined to `e2e/fixtures/collaboration-disclosures.ts`:
the current human-only composer labels its group `Issue participants`, whereas
the helper still requests `Issue participants and AI targets`.

The Desktop failure is being diagnosed separately in
`e2e/fixtures/collaboration-records.ts`. Original screenshots show the ordinary
child still has its parent and the top-level Relations menu exists, but its
submenu never opened after the synthetic hover. Verify native interaction
before deciding whether this is a fixture or product defect. No retries,
timeout extensions or weakened assertions are planned.

## Original evidence

- `research/full-browser-failures.txt`: exact five failures and stack traces.
- `/Users/artisan/.multica/personal-work-20261202/full-e2e-original/collaboration-account-desk-fcee6-survive-popouts-and-restart-chromium/desktop-account-failure.png`:
  parent breadcrumb and property are visible; Relations is present but closed.
- Adjacent `desktop-account-responses.json`: issue and parent HTTP reads returned
  200; no relation mutation occurred before the failed assertion.

## Findings and changes

The mention helper now uses the actual human-only accessible group label.
The four previously blocked flows still assert comment persistence, exact mention
recipients, role/authority refusals, no shared commands and account navigation.

The original Desktop screenshot shows a closed Relations submenu rather than a
missing parent. A fresh run of the unmodified hover helper passed the complete
journey in 18.5 seconds, so parent data loss is not established. The relation
helper now opens the submenu with its supported `ArrowRight` keyboard action and
asserts `aria-expanded=true` before selecting the same visible actions. It still
removes/re-attaches through UI and asserts both persisted `parent_issue_id`
values. This removes native pointer ownership from business-flow setup; it does
not claim comprehensive native hover coverage.

## Verification

Environment supplied and verified by parent: production Web `127.0.0.1:13494`,
API `127.0.0.1:18574`, built Electron renderer `127.0.0.1:5668`, private config
`/Users/artisan/.multica/personal-work-20261202/repair/legacy.json`.
Source revision observed: `2665904ba4816c7f48392dbf29c797d016ea4a6f` plus retained
uncommitted changes. All browser runs use one worker and zero retries.

1. `pnpm --filter @multica/views exec vitest run collaboration/comment-composer.test.tsx issues/actions/__tests__/issue-actions-menu.test.tsx`:
   2 files, 27 tests passed. Existing owning-layer tests cover human mention UI and
   presence/absence of the remove-parent action.
2. Directed five original failures: **5 passed / 0 failed / 0 skipped**, 1.1 min.
   This includes the repaired mention label and unmodified native relation helper.
   Log: `/Users/artisan/.multica/personal-work-20261202/repair/collaboration-directed-before.log`.
3. After keyboard helper change, directed native journey passed both relation
   operations, then failed at the later native clipboard readiness assertion:
   `native=false`, `contents=false`, `document=true`. The existing 5-second focus
   budget and actual clipboard assertions remain unchanged. An unrelated live
   Electron process was observed and preserved. Original failed evidence:
   `/Users/artisan/.multica/personal-work-20261202/repair/collaboration-relation-directed.log`.
   This new failure is not reported as a pass or suppressed.
4. Complete five related spec files: **16 passed / 0 failed / 0 skipped / 0 not
   executed**, 1.9 min. The complete Desktop relation/history/restart case passed
   in 15.8 seconds, including actual native clipboard focus and copy. Log/report:
   `/Users/artisan/.multica/personal-work-20261202/repair/collaboration-full.{log,json}`.
5. `git diff --check` for both changed fixture files: passed.

## Original failure disposition

| Original file / case | Root cause or observed failure | Final related-suite evidence |
| --- | --- | --- |
| `collaboration-account-desktop.spec.ts:379` / Desktop child links, recorded pages and result notifications survive popouts and restart | Relations submenu did not open after hover; parent remained present. Supported keyboard opening now explicitly asserts expansion. | Passed 15.8 s, same full business assertions. |
| `collaboration-boundaries-web.spec.ts:261` / Gap 7: hidden manager actions POSTed by the wrong role are refused and change nothing; source members discuss without execution authority | Stale shared mention-group label after human-only collaboration contract. | Passed 6.9 s. |
| `collaboration-mention-journeys-web.spec.ts:41` / Web offline mentions survive a fresh context and edits notify only newly added people | Same stale label. | Passed; JSON report retains exact duration and assertions. |
| `collaboration-mention-journeys-desktop.spec.ts:97` / Desktop offline mentions survive a fresh profile and edits notify only newly added people | Same stale label. | Passed 14.4 s. |
| `collaboration-workbench-web.spec.ts:27` / Web workbench keeps account scope through comments, handoff and revocation | Same stale label. | Passed; JSON report retains exact duration and assertions. |

## Limits

No production code changed in this lane. Native pointer focus/hover itself is
not established as a product defect: the original hover passed on fresh execution,
and a separate clipboard readiness check demonstrated OS focus could be absent.
The stronger submenu setup avoids that unrelated precondition while retaining
the intended relation, cross-workspace, history, notification and restart risk
coverage. An intervening focus failure remains recorded as failed evidence.
Parent owns final repository gate and all formerly skipped cases.
