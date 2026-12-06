# Final source and release-gate review

## Scope

Reviewed all release-task changes from initial main
`1aa38db74d09a40a50140d1b6ccd2757b19101d0` through
`8dc133a3ac312b73eae96fa8180b331a0617419e`, plus the completed uncommitted
release hold/pin workflow, contract tests and release instructions. Read the
task PRD/design/implementation plan, curated changelog/E2E contracts, affected
Desktop/Web/Views quality sections and Server database-fixture rules. Historical
archive deletions and unrelated evidence are outside this review. No runtime,
database, browser, clean-worktree, Git publication or artifact mutation was
performed by this reviewer.

## Findings fixed

- Added the fork offline hold, complete draft-triplet reuse, independent metadata
  pin and fail-closed requalification contract to the authoritative
  `.trellis/spec/guides/changelog-release-flow.md`. The specification now agrees
  with `.github/RELEASING.md` and the executable workflow. The upstream-only
  GoReleaser/Homebrew path is explicitly outside this fork staging gate.
- Identified that the delivery SQL/config inventories called annotated tag
  object `5fa971862790f6ca90811e425a2cb0279e0eb47a` their `baseline_commit`.
  The parent corrected both files to peeled commit
  `7c9e6bf2c045a28787c86a24954c429113847fdb` and retained the original value as
  `baseline_tag_object`. Re-read both corrected records. This was provenance
  labeling; the content comparisons remained valid.

## Review conclusions

- Release-task changes do not modify production application behavior or SQL.
  The two Views assertions verify the current explicit workspace/AbortSignal
  query contract. No dependency was added.
- Heartbeat repairs refresh only the positive fixture's exact runtime timestamp;
  they preserve production freshness and authority rejection. The synthetic
  expired-heartbeat regression exercises all five original payload cases and
  restores the prior timestamp. Knowledge expiry retains the two-second TTL,
  verifies live admission, and waits for both database and host clocks.
- Conversion allocation rejects missing, default, mismatched and overridden
  connection targets before writes. The distinct secondary API remains explicit.
  Current authorized material/preparation readiness, consent, native recovery,
  geometry, creation identity and original-request assertions remain intact.
- Help/menu repairs follow the actual avatar entry and retain keyboard order,
  focus, target sizes, collapsed rail dimensions and navigation outcomes. Layout
  stabilization waits for real loading/finite animation completion without
  increasing geometry tolerances or changing product UI.
- PAY cancellation handling is limited to exact current-detail/catalog GET
  response-body failures whose own request confirms `net::ERR_ABORTED`. It
  records cancellation separately and requires a complete current detail
  request started after each reload. Writes, unconfirmed failures, other
  transport failures, JSON/schema errors and stale details cannot pass through
  the exception. Other recovery helpers retain newer-revision and exact-receipt
  checks; requirements-history errors remain fatal.
- Windows stable-baseline selection is opt-in, verifies the exact named installer
  checksum before publishing its identity, and supplies the same baseline to
  lifecycle and updater acceptance. Delivered native evidence states version
  0.9.0 to 0.9.1, candidate source `ac18b695`, unsigned status, and full-download
  fallback after the old blockmap returned 404; it does not prove differential
  updating, signing trust or real-model behavior.
- Both image merge jobs honor the exact-tag hold, with ordinary dependency
  success keeping Release publication skipped. The independent metadata pin
  executes after preparation and before artifact upload/builds. Metadata binds
  the feed, notes, immutable commit/base and timestamp. Changed history/content
  therefore fails before promotion, including after clearing the hold.
- Independently enumerated all **1,936 SQL files** and found zero differences
  against the peeled v0.9.0 baseline. Rehashed all **43 configuration inventory
  inputs** at baseline and current HEAD: no recorded-hash mismatches. Upgrade
  docs preserve authentication/admin instructions, delimit CLI unknown-backend
  preservation, explain local preference migration, and require exact packaged
  guide bytes and separate final-artifact qualification.

## Findings not fixed / remaining operational gates

No unresolved blocking source defect was found. The following are acceptance
work owned by the parent, not established by this source review:

1. Complete the repaired PAY Web/Desktop replay and remaining supplemental
   artifact journey. Produce the final unique-case inventory, preserving prior
   failures and explicit N/A/skip dispositions.
2. Freeze the final source and refresh every delivery source identifier and
   runtime-source-equivalence record. Retain the accepted Windows artifact's
   actual build source rather than relabeling its bytes as a later build.
3. Keep the tag-specific hold active before tag push. Verify the held workflow,
   exact changelog triplet/draft/pin, final Linux package, fresh v0.9.0 upgrade,
   restart, backup restore, first install, image architecture and guide hashes.
4. Upload exact accepted files while still draft, verify remote assets, then
   clear only the hold and rerun preparation plus dependents. Require the pin and
   final publication to pass; retain exact tag/commit/feed/artifact hashes.
5. Final report must keep unsigned Windows, amd64 emulation, controlled providers
   and excluded historical compatibility cases explicit, and finish only owned
   environment cleanup and Trellis lifecycle work.

## Verification executed

- Focused executable Windows candidate/conversion admission/PAY/recovery and
  changelog publication contracts: **89 passed, 0 failed, 0 skipped** in
  `dist/qa-v0.9.1/release-final-review-node.log`.
- Rechecked final completed workflow/publication files after the other reviewer
  finished: **14 passed, 0 failed, 0 skipped** in
  `release-final-review-publication-final.log` (overlaps the preceding run).
- TypeScript project including every modified E2E `.ts` file: **pass**, exit 0,
  `release-final-review-typecheck.log`.
- Modified Views tests through their package ESLint configuration: **pass**,
  `release-final-review-views-lint.log`.
- Scoped E2E ESLint: **pass** with the established import-declaration debt
  excluded and the valid Playwright empty fixture parameter allowed via
  `no-empty-pattern.allowObjectPatternsAsParameters`. The plain shared config
  initially flags those three existing parameter patterns; the original result
  remains in `release-final-review-lint.log`. No application/test behavior was
  changed to satisfy that configuration mismatch.
- Scoped whitespace checks: **pass**. Parent-owned full workspace lint/typecheck,
  15,008 frontend tests and complete 77-package Go verification were not repeated;
  their retained evidence remains the full-runtime gate.

Reviewer changes ready for integration are only this report and
`.trellis/spec/guides/changelog-release-flow.md`.
