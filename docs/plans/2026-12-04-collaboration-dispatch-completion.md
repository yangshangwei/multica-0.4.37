# Collaboration dispatch completion implementation plan

**Goal:** Complete and verify the approved W1–W4 task, preserving single-Issue identity, whole-task sharing, dispatcher acceptance authority, recovery and Web/Electron parity.

**Architecture:** Continue the existing task in its isolated worktree. Backend owns transactional conversion and authorization; Core owns durable requests and server queries; shared Views own the three entry points. Verify actual production Web and native Electron builds against a task-owned API, then verify both compatibility directions with pinned baseline artifacts and separate databases.

**Tech stack:** Go/PostgreSQL/sqlc, TypeScript/React/TanStack Query, Vitest, Next.js, Electron and Playwright.

**Execution:** User explicitly requested planning followed by execution in this session. Trellis implement/check sub-agents execute bounded lanes without further approval; coordinator owns environment allocation, integration, evidence, documentation and commits. Existing PRD/design/API contracts and V01–V24 remain authoritative.

## Baseline and change boundary

- Task: `.trellis/tasks/12-04-triage-iteration-collaboration-dispatch`; already approved and `in_progress`.
- Worktree: `/Users/artisan/.codex/worktrees/triage-collaboration-dispatch/multica-0.4.37`; branch `codex/triage-collaboration-dispatch`; initial HEAD `1896a718123926034c34ca1e1c38fff012854227`.
- Preserve the source checkout and its unrelated changes. The 69-file dependency overlay is recorded separately in `implementation-baseline.json`.
- Current gap: first-pass code and selected passing journeys exist, but complete acceptance and final-source verification are missing. Repair demonstrated failures at their owning layer; no new dependencies, broad cleanup, product scope changes or shared-environment writes.
- Historical evidence: Core 360 files / 4,992 tests passed; ordinary conversion Web r05 and native Desktop r03 passed; later r04 builds have no corresponding final journey pass yet. Do not repeat the stale progress report's assertion that the latest journeys failed.

## 1. Re-establish source and resource evidence (coordinator)

- [x] Record current changed paths and hashes, task status, dependency baseline, API/Web/renderer process identity and database identity without secrets.
- [x] Verify existing private launchers and configuration; allocate fresh named databases for complete package verification and isolated old-server compatibility. Record exact lane permits before tests.
- [x] Reuse existing immutable historical logs; assign new run IDs for this continuation.

## 2. Close backend acceptance gaps (backend implementer)

**Files:** `server/internal/service/collaboration_conversion*.go`, `ordinary_conversion_fence_test.go`, affected handler/router conversion tests, migration initiator tests and directly related owners where a demonstrated regression requires a fix. Coordinate any SQL/query/schema change before writing generated files.

- [x] Map V07–V10, V18–V19, V21–V23 and AC1/2/4/5/6/7 to actual assertions; distinguish implemented, verified and missing.
- [x] Add meaningful missing tests for two commit orders of ordinary writers/execution boundaries, exact replay/notification uniqueness, iteration facts, external recipient content protection and independent acceptance identity.
- [x] Run the allocated service/handler/migration/router suites sequentially per database; use `-race` for relevant concurrent tests. Preserve failures and fix the owner, not the assertions.
- [x] Run `go -C server build ./...`, appropriate `go vet`, formatting/diff checks. Report exact commands, run inventories and uncovered requirements.

## 3. Close client and entry behavior gaps (client implementer, parallel with 2)

**Files:** `packages/core/collaboration/conversion*`, `packages/core/api/conversion-client.test.ts` and conversion transport; `packages/views/collaboration/{conversion-form,conversion-overlay-host,creation-form}*`, issue/triage/iteration wiring and corresponding tests/locales.

- [x] Map V01–V06, V11–V17, V20–V21 to canonical Core tests and a small set of actual component bindings.
- [x] Verify identity return, storage failure, absent/rejected/incomplete recovery, old-server controls, complete triage fields and iteration draft precedence; add missing regression tests before local fixes.
- [x] Run Core/Views typecheck, lint and affected tests; finish full affected package tests once final source is stable.
- [x] Relay all product-code changes to the platform lane before final builds. Keep schema/API contract changes coordinated with backend.

## 4. Complete platform acceptance (E2E implementer)

**Files:** `e2e/collaboration-conversion.spec.ts`, a dedicated conversion fixture if needed, task-owned evidence under `.artifacts/dispatch-completion/`. Report product bugs to their owning implementer.

- [x] Expand the existing production Web/native Electron journey to cover ordinary/iteration conversion, triage acceptance with/without iteration and iteration creation/draft behavior.
- [x] Exercise a distinct human dispatcher/recipient and self acceptance through existing delivery flows; inspect original ID/number/source/project/iteration/counts and notifications via API/DB assertions.
- [x] Exercise shared historical content, controlled file download/revocation, original-result recovery and original-link reclassification. Use synthetic actors/files only.
- [x] After lanes 2/3 settle, coordinator rebuilds/restarts only owned artifacts. Rerun complete conversion journeys on the frozen final build; capture source/runtime identity and screenshots, and evaluate visual changes before further UI edits.

## 5. Compatibility and final verification (coordinator plus freed lane)

- [x] Pin baseline `1896a7181` artifacts in a separate checkout. Run old server only against its own old database; new client must preserve ordinary actions with conversion unavailable.
- [x] Run fixed old client against new server; verify original-link bridging, converted ordinary-write refusal and retained historical receipt reading. Never attach old server writers to converted data.
- [x] Run the repository's complete verification gate using a verified private environment, or record the exact gate components and any independently reproduced infrastructure blockers. Mandatory skips/not-run do not pass acceptance.
- [x] Dispatch independent `trellis-check` with the final diff and evidence; resolve verified findings and rerun checks affected by fixes.

## 6. Documentation, integration and finish (coordinator)

**Files:** task progress/checklist/evidence, relevant `.trellis/spec/`, bilingual collaboration/triage/iteration documentation and affected builtin skill source maps.

- [x] Replace stale planning status at the top of active artifacts with the recorded approval and actual execution state; preserve dated historical reports.
- [x] Update user-facing behavior and executable contracts, including conversion restrictions and upgrade/rollback limits.
- [x] Verify source checkout preservation; separate dependency overlay from task changes when preparing commits. Exclude logs, secrets, binaries and test artifacts from product commits.
- [x] Prepare reviewable commits using conventional intent plus Lore trailers, without pushing or deploying. Product gates are complete; commit/archive/journal follows the final evidence reconciliation.

## Acceptance record

Maintain `research/completion-verification.md` with AC1–AC8 / V01–V24 evidence links and explicit pass/fail/skip/not-run. A successful build or prototype does not prove product behavior. No numerical completion percentage or full-pass claim until the necessary gates have evidence.

## Outcome

Acceptance passed on2026-12-05. Final evidence: task `research/completion-verification.md`, independent review, and `.artifacts/dispatch-completion/runtime-proof-final.json` / `final-source-audit.json`. The exact default makecheck command was decomposed into the recorded component checks to honor package database isolation and password/native/compatibility prerequisites. Original failures, interrupted runs and unrelated opt-in skips remain visible. Commit/archive completion is recorded in the task metadata/journal.
