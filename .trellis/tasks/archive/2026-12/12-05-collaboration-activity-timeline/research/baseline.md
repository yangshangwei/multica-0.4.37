# Baseline and work ownership

- Starting HEAD: `e9d23f1f6` (handoff history repair verification).
- Working branch: `main`; no branch switch is performed because this checkout has independent ongoing work. This task is local and not PR-backed.
- Staged changes before work: none.
- Existing unrelated changes: both collaboration locale files and collaboration-detail.md spec. Task-specific hunks must be selected against the captured pre-task baseline; do not stage those entire files.
- Baselines: `/Volumes/artisan/dev-cache/tmp/collaboration-timeline-baseline-20261205`.
- Implementation agent ran baseline before edits: `pnpm --filter @multica/views exec vitest run collaboration/activity.test.tsx collaboration/information-history.test.tsx collaboration/detail-auxiliary.test.tsx locales/parity.test.ts` — **4 files, 85 tests passed**.
- `main-preview` is human-owned with mismatched API provenance and no running Web. Do not reuse or stop it. `sidebar-favorites` is stopped.
- Verification agent is preparing an isolated synthetic-data environment or bounded actual-component fixture, owned by this task.
