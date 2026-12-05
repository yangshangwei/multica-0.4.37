# Execution log

## Authorization and baseline

- User approved the final plan on 2026-12-05 (Asia/Shanghai), including ordered T1 → T2 → T3 implementation and verification. No deployment, publication or merge authorized.
- Baseline HEAD: `d3eda08e7c15b018e7a022d4654be2ec721e5e0a`, unchanged from planning. No tracked staged/unstaged changes at start; 579 untracked status entries retained.
- Existing Workflow/Participants and task manifests still match the design assumptions. No material scope/permission/acceptance drift found.
- Parent coordinates integration; only the child actually being worked is activated.

## Baseline regression gates

- PASS: `pnpm --filter @multica/core exec vitest run collaboration/participant.test.ts collaboration/participant-schema.test.ts collaboration/presentation.test.ts collaboration/operation.test.ts collaboration/access.test.ts` — 5 files, 58 tests.
- PASS: `go -C server test ./internal/collaboration -run TestCollaborationAccessKeepsMembershipAndParticipationIndependent -count=1`.
- Work branch: `codex/collaboration-participants-a`; unrelated untracked files preserved.
- Impeccable context loaded once for participants; approved task design and incumbent UI are authority. Detector deferred until candidate ready.
- Native computer-use inventory available. Browser CUA unavailable; native OS pointer validation remains possible via task-owned Electron.

## Acceptance allocation

- Allocated through `prepare_check_environment` without automatic GC; password API launched in task-only registry `.multica/participants-a-registry`.
- Name `check-20261205102800-81691`; API 18572, production Web slot 13492, Desktop renderer slot 5666. API health proves pid 81920 and baseline commit d3eda08e7c.
- Health/config saved under `artifacts/qa/participants-a-20261205/`. Private environment retained in ignored registry; no credential content included in evidence.
- Candidate Web/Desktop builds deferred until T2 candidate is stable. Existing main-preview/expired environments untouched.

## T1 gate

- Independent Trellis check PASS after fixing a shared locale-key collision: preserve author `permissionContext`, introduce roster `keyPermissions`.
- 138 tests passed (Workflow/comment-list/locale parity), scoped ESLint and Views typecheck passed. T1 file ownership released to T2.

## Concurrent work and supplemental contracts

- Other tracked edits appeared during T2, including Core comment invalidation, comment tests, unrelated E2E fixtures and Go tests. Captured file hashes/diff under task QA artifacts; these are not participants implementation ownership and must not be swept into task commits.
- Service regression first attempt FAILED (3 forbidden errors) because the password API environment was inherited by legacy fixture users. Corrected only test process `MULTICA_AUTH_MODE=legacy`; isolated Go database unchanged. All 3 canonical service tests PASS (source-membership fallback, retired-history preservation, voluntary leave/recovery). Both logs retained.

- Separate legacy regression API allocated: `check-20261205103823-89733` (API 18574, Web 13494, renderer 5668). No candidate build started yet. Database/registry records are isolated from the password lane and existing user environments.

## T2 independent-check correction

- Found a pre-existing Core recovery behavior contradicting the approved GET-only removal acceptance: `recoverCollaborationAction` queried the original receipt then auto-POSTed on 404. Root approved a narrowly necessary implementation-boundary extension in `action.ts` and canonical tests: remove-only no automatic replay, preserve other actions. This implements the approved acceptance without changing API/permission/product scope; no user re-approval required.
- Checker also correcting old-server removal affordance gating and verifying focus after a cancelled close-animation handoff.
- First Web compilation completed, but startup was correctly refused because tracked source/test digest changed during build. No failed build presented as a running candidate; Desktop candidate will be rebuilt after review fixes.

- Narrow checker corrections reproduced red before fix: absent receipt auto-replay, malformed/unrelated removal success retirement, old-server management affordance, and cancelled close-animation focus. Core selected gate now 64 tests passing; targeted Workflow cancellation regression passing.
- Consequence of approved GET-only removal recovery: an original request that never reached the server remains pending; no new resend/discard workflow is introduced. Record this boundary in final delivery.

## T2 gate

Independent check PASS: Core 64 tests / Views 148 tests; scoped ESLint, Core+Views typechecks and diff check passed. Product/tests frozen. T3 owns E2E helpers/real runtime evidence next.

## First real application acceptance

- PASS S3 governance (1/1) and actual Electron drawer/participant pointer regression (1/1), no skips.
- Focused Chromium workflow/source tests PASS: header invite/handler preservation/breakpoint input, real source member discussion after removal, frozen409, committed POST response loss then same-key GET with one POST, actual source editor node/input retention and pending Escape lock.
- Visual matrix FAILED strict geometry: entry36→38px after avatar snapshot caused requirements+2px. Measured start-aligned400px popup overlapped primary by145.7px in1360 split detail. Visual verdict88/revise persisted before correction.
- Minimal fix: trigger py-1 and desktop end alignment, no new state/observer. Scoped ESLint/diff pass. Rebuilding candidate; rerun strict geometry + primary nonintersection before final screenshot verdict.

- PASS legacy Electron account/tab/popout/viewer/server regression:2/2 (18.8s), extended with opened roster preconditions. Other-task initiator fixture hunk preserved separately from owned22-line patch.
- Corrected desktop geometry pass, but390px initial snapshot width148→195 caused row wrapping and+52px content shift. Narrow metadata slot will always occupy its own row below768; no fake count/avatar needed. Diagnostic batch continues through all cells with failures retained, then strict confirmation.

## Final integration gates

- Final Core64/64 and Views219/219 (8suites including hidden popup/maximize/comment regression) PASS. Web/Desktop consumers typecheck PASS and production builds PASS. Scoped static/lint/E2E strict typecheck PASS.
- Web final delivery3/3, including12visual cells allPASS; exact1invitePOST; real source membership and SourceAction; native automated1/1 PASS. Legacy Web2/2 and Desktop2/2 PASS.
- Native macOS CUA OS-coordinate entry/close/menu observations PASS on task-private copied Electron bundle. Optional hold coordination failed840s release timeout; kept separate from direct OS proof. No release-final screenshot claimed.
- Shared default backdrops retain100/150ms opacity fades, reduced taskcontent animation/Sheet movement disabled. No physical device/Windows/Linux/packagedMain/provider claim.
- Additional explicit formal-result coordinate proof and all affected four-role helper consumers being finalized before archive.

- Final affected four-role consumers PASS2/2; expanded both-section before/open/closed layout matrix PASS12/12 with all0px. Final work commit 0a2dc92e58377e795cdaa5f35f43628e7c88fdf8.
