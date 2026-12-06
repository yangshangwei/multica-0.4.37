# Avatar menu C — final acceptance

Date: 2026-12-06 (Asia/Shanghai). Final plan approved before implementation. Original task reused.

## Delivered behavior

- Existing bottom-left avatar entry now contains clickable identity and exactly six visual rows: Theme, Sidebar settings, Preferences, Shortcuts, Help and feedback, Logout.
- Theme retains the stored Light/Dark/System selection, awaits native persistence, keeps the menu open and fences overlapping/session-replaced operations.
- Sidebar settings reuses existing Simple/Full, favorites and width owners. Full can edit favorites without switching mode; compact navigation omits width.
- One shared personal Sheet opens Profile, extracted personal Preferences and Shortcuts without route/workspace/tab changes. Desktop injects existing Appearance. Zero/pending/failed directory cases remain usable without workspace headers.
- Latest profile revision is saved before close/section change, including A→pendingB→A. Failure retains the draft; explicit discard is bounded. After10s the user can close with an unconfirmed-result notice; reopening waits and reconciles rather than overwriting newer work.
- Same-user credential replacement, API replacement, queued writes, avatar completion and language timers cannot publish into a replacement session.
- Help contents are reused; actual route workspace admits Docs/Changelog; account-only Feedback/version remain valid. Existing logout is retained.
- Pointer and keyboard submenu dismissal, complete-close root focus, compact handoff, crop-dialog/shortcut Escape and narrow scrolling are covered.

## Verification

Final unified runtime run: **16 passed,0 failed,0 skipped**,325.9s. Source: `research/final-runtime-summary.json`; full report and screenshots: `artifacts/qa/avatar-menu-c-20261206/final-r9/` and `final-r9-report.json`.

| Suite | Passing cases | Evidence owned |
|---|---:|---|
| avatar-menu-c |4| Production Web + real Electron behavior and visual matrices |
| sidebar-display-mode |4| Modes,favorites,source draft nodes,compact focus,native zoom |
| sidebar-navigation-identity |2| Actual logout/relogin and separate-account preferences |
| sidebar-icon-rail |2| Collapsed navigation,overflow,restored width |
| global-scope-navigation |2| Page/filter/scroll restoration across scopes |
| desktop-settings |1| Keyboard Help→Updates and existing grouped settings |
| desktop-appearance |1| Real native controller,System resolution,disk persistence,restart,multiple windows |

Independent final visual review:95/100 pass,14 current-run images inspected with measured tab/theme geometry. See research/visual-verdict.json and visual-review.md.

Visual matrix includes English/Simplified Chinese,Light/Dark,expanded/icon sidebars,390px,extra320px,low-height and200% native zoom; all five desktop skins. Theme text Range bounds and first/current/last personal tabs are measured. Synthetic actors with long names and emails exercise identity truncation/accessibility. Email is seeded only for verified test-created actor rows and read through the genuine API; this does not add/test a product email-editing operation. Captures are running product evidence, not concept art.

Full unit results: Web36 files/324 tests passed; Desktop109 files/1355 tests passed. Task-focused suites passed throughout: final menu/AppSidebar127 tests,latest menu13 and panel10,root focused7 files78 tests (overlapping runs are not summed). All affected package typechecks and lints passed; existing warnings are documented in `package-checks.md`. Shared UI export check passed.

## Existing failures, retained honestly

Full Views first run:8177 passed/6 failed out of8183. Serial rerun resolved four timing failures without edits. Two unrelated agent tests expect an obsolete one-argument `listAgents` call; a HEAD-only source tree independently reproduces those exact two failures (26 pass/2 fail). No task code is involved. Full Views is therefore not reported as all green. See `views-suite-baseline.md` and retained logs.

Static analysis reports10 unchanged unused files,1 unused devDependency,3 unlisted imports; all finding files were compared with HEAD and are unrelated. No new task finding. The original checkout also contains archived source snapshots causing643 unlisted-import noise; the clean acceptance snapshot isolates the14 actual baseline findings. See `static-analysis-baseline.json`.

No Go/backend tests were required: no backend,API,database migration or dependency changes. No deployment,push,installer release,Windows/Linux package or physical screen-reader validation was performed.

## Independent review and repairs

Independent reviewer reproduced and fixed stale profile reconciliation overwriting a newer timezone. Native evidence exposed disappearing recovery-button focus and nested-menu close animation focus races; event-owned handoffs and native completion restore focus without timeout repair. Visual inspection plus DOMRange measurements exposed Chinese System text overflow and320px panel tab clipping; both fixed and passed final runtime assertions. Earlier failures remain documented, never counted as passes.

## Source and environment provenance

Implementation began on d6dd6c33f7. Another task committed55d4a83ef2 during work; its edits were preserved. Current checkout historical artifact deletions produced a1.68GB git diff exceeding existing launcher limit, so acceptance used `/private/tmp/multica-avatar-menu-c-acceptance` at the original HEAD plus a hashed application overlay, with workspace package links pointing into that snapshot. Every task source file matches the acceptance snapshot; manifests and API/Web/native provenance are retained under research/. API18390,production Web13310,native renderer5484 used a dedicated test database and synthetic accounts. No existing environment was adopted or destroyed.

## Change ownership and simplification

Exact36 product/test/spec paths are in `research/task-owned-paths.txt`. Existing personal General controls and help content are extracted once and reused; unused old width-menu wrapper was removed. AppSidebar delegates the focused account menu and hosts the shared panel outside responsive replacement. Existing routes,preference keys,platform adapters and business logic remain authoritative. No new persistent state source or dependency.

Remaining material limitations are the verified baseline suite/static-analysis findings and the platform evidence bounds above. Task behavior has no known outstanding blocker.

## Delivery commit

Task-owned source/tests/specs committed as `33fdfab0a4e3794e674f5381578cc68dd59ffdea`. No remote push or deployment performed.
