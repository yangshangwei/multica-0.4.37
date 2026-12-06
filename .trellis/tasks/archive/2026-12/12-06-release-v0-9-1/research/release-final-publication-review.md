# Final publication gate review

Reviewed at source `c019fe090398822b8b2826b5fd4f248bcba415fe`, then implemented the explicitly authorized hold/pin changes in the original checkout. Scope: `.github/workflows/release.yml`, `scripts/changelog-workflow.test.mjs`, `.github/RELEASING.md`, existing final Linux tools and `docs/releases/v0.9.1-upgrade.zh-CN.md`. No repository variable, tag, release, draft, workflow run or runtime was changed by this lane; no commit/push occurred.

## Blocking ordering issue and implemented gate

Before this change, pushing v0.9.1 automatically ran verification/preparation/builds, pushed named version and `latest` manifests, and called `publishRelease`. That helper creates/reuses a draft, uploads the three changelog files, then unconditionally PATCHes `draft=false`. It does not inspect offline package, Windows acceptance or rehearsal evidence. An existing draft is not a hold, and cancelling after artifact upload is a timing race. `prepareRelease` requires the remote tag to resolve to the same full commit, so pure local-tag preparation cannot use that helper.

The implemented minimal gate uses two repository variables:

- `RELEASE_HOLD_FOR_TAG=v0.9.1`: job-level conditions skip both `docker-backend-merge` and `docker-web-merge`. Default success dependency semantics then skip `publish-changelog`. Verify, changelog and digest builds still run. The two merge jobs are where version/`latest` tags become discoverable. Digest-addressed images and the Git tag may already be visible. This fork hold does not cover upstream-only GoReleaser, which remains irrelevant for yangshangwei/multica-0.4.37.
- `RELEASE_QUALIFIED_CHANGELOG=v0.9.1:<metadata SHA-256>`: after preparation and before artifact upload/build consumers, the workflow hashes the exact `changelog-metadata.json` bytes. That validated metadata already binds feed, Markdown, release entry, full commit/base and timestamp. A matching-tag mismatch/missing file fails; malformed configured pins also fail. An unset pin or valid other-tag pin leaves normal releases unchanged. The pin remains when the hold is cleared, closing the race where a full rerun could regenerate different history before public promotion.

No new command, dependency, persistent service or alternative publication implementation was introduced. The existing publisher still performs its final immutable tag/history checks.

## Byte stability of the draft triplet

`prepareRelease` discovers published history, resolves local and remote tags, then reuses `published_at` from a matching draft's validated complete triplet. `generateChangelog` derives `generated_at` as the later of that release timestamp and prior history's `generated_at`; it does not sample a new clock after receiving the explicit publication time. With the same tag commit and published history, feed, Markdown and metadata reproduce exactly. A new wall-clock day alone does not change them.

A new regression uses the real `prepareRelease`, a disposable Git repository and read-only fake GitHub responses. It prepares once, exposes the complete result as a draft, advances the mocked wall clock by one day, prepares again and compares all three files byte-for-byte. The qualified metadata gate separately executes the actual workflow inline script with unset/other-tag/matching/malformed/changed/missing cases. Changed published history can legitimately alter generation, but the persistent pin now fails before any consuming build or manifest promotion; do not remove the pin to silence that failure.

## Exact coordinator sequence

All commands below are a plan for the main session; none were executed here. Use explicit `--repo yangshangwei/multica-0.4.37` for every gh operation.

1. Finish required acceptance and review; commit the gate changes and all selected task changes. Integrate the immutable candidate to main and confirm remote main's full SHA. Do not tag an old commit lacking the hold/pin implementation.
2. Before pushing the tag, set `RELEASE_HOLD_FOR_TAG` to `v0.9.1` and read it back. Confirm no existing v0.9.1 tag/release conflicts. Create the immutable main tag and push once. Do not move it after builds start.
3. Wait for the held Release run's verify, changelog and every backend/web digest build to succeed. Require both merge jobs and publish-changelog to be skipped. Download that run's `release-changelog` artifact to a fresh directory, checking run head/tag and artifact identity.
4. Verify all metadata fields and hashes. Set `RELEASE_QUALIFIED_CHANGELOG` to `v0.9.1:<SHA256 of exact metadata bytes>` and read it back. While hold remains set, create a draft with `gh release create v0.9.1 --draft --verify-tag --target <full-sha> --notes-file <feed-dir>/changelog.md`. Upload exactly `changelog.json`, `changelog.md`, `changelog-metadata.json`. Inspect isDraft/target/status and redownload to confirm all three hashes. Do not overwrite an unexplained existing draft or use the moving target `main`.
5. Export the final tag commit with the existing clean-worktree `dist/qa-v0.9.1/stage-final-source.py <full-sha> <new-stage-dir>`. Use the recorded immutable export/hash, not a dirty working tree or local Web output. Build with explicit full commit and exact feed:

   ```bash
   VERSION=v0.9.1 COMMIT=<full-sha> bash <stage-dir>/scripts/build-offline-upgrade.sh \
     --platform linux/amd64 --output <new-final-build-dir> \
     --changelog <feed-dir>/changelog.json
   ```

   The export has no `.git`; both VERSION and COMMIT overrides are mandatory. The normal builder stages the feed, compiles, saves the three amd64 images, copies the guides and writes checksums. Inspect actual image architecture, API/CLI version/source, embedded feed and saved-image configs. Compare all1936SQL paths/hashes, environment configuration and exact packaged README.md/操作文档.md. The old `docker-verified-bin/docker` adapter is pinned to preliminary ac18 images and must NOT be on PATH for this final build. If transport recovery is needed, produce a new exact-source/feed proof; never relabel old images by changing only MANIFEST.
6. Save the final package and image archive before restoring the v0.9.0 image tags for rehearsal. Reload the exact checksum-verified baseline archive's images, then prepare BOTH final password/device projects before the first upgrade changes the shared pgvector tag:

   ```bash
   python3 <qa>/linux-final-tools/linux-rehearse.py prepare password
   python3 <qa>/linux-final-tools/linux-rehearse.py stop password
   python3 <qa>/linux-final-tools/linux-rehearse.py prepare device
   python3 <qa>/linux-final-tools/linux-rehearse.py stop device
   ```

   The final tools use unique `v091-final-*` projects and shared private directory `dist/release-build/v0.9.1/linux-private/final`. Their resume path correctly uses `compose start` and proves old image IDs before the shipped wrapper loads new images. Keep that correction; `compose up` could silently replace baseline PostgreSQL before the wrapper. Copy the exact final extracted package into an allowed Docker-shared path, create a receipt with full commit, image/feed hashes and **qualification_stage=final**, then run:

   ```bash
   python3 <qa>/linux-final-tools/linux-rehearse.py bind <absolute-final-receipt.json>
   python3 <qa>/linux-final-tools/linux-run-upgrade.py run
   python3 <qa>/linux-final-tools/linux-run-upgrade.py cleanup
   ```

   Require both modes' original sessions/fresh login/data/uploads, exact894migration names/timestamps, unchanged schema, valid indexes, restart, actual backup restore and fresh install. Verify report stage is final and every package/source/hash binding matches. The script permits either preliminary/final receipts; the coordinator must enforce final here. A changed package cannot reuse the immutable receipt/project evidence.
7. Deliver the verified Linux archives plus sidecars and exact accepted Windows bytes to the requested directory. Windows SHA-256 remains `c3d66a830ea785f5beef6e40f0ab6d14ccc2d0d41e1e3815411657befc3f162b`; retain ac18 build provenance plus evidence that later commits changed only tests/docs/workflow, not Windows runtime or packaging inputs. Update source-equivalence scope for the final commit. Keep unsigned/SmartScreen limits explicit. Upload all qualified installers, update files, guides, inventories and sanitized reports to the still-draft release and verify asset names/sizes/digests.
8. Recheck all gates, then delete ONLY `RELEASE_HOLD_FOR_TAG`; keep `RELEASE_QUALIFIED_CHANGELOG`. Prefer rerunning from the completed successful changelog job with `gh run rerun <run-id> --job <changelog-databaseId>`. Obtain the databaseId from `gh run view <run-id> --json jobs`, not the browser job URL, and require exactly one matching successful job at the qualified run/tag/SHA. GitHub explicitly reruns the selected job and its dependent jobs; in this graph that includes preparation/pin, both image builds, both merges and publication, while successful verify is an ancestor and is reused. A full workflow rerun remains valid. Never rerun only a merge/publisher or use `--failed`; preparation must execute the persistent pin before builds. The publisher will verify the same tag/history, preserve the already-uploaded additional assets, and turn the matching draft public only after successful image merges.
9. Monitor completion; download the second run's triplet and published assets to fresh directories and compare with qualified bytes. Record final source, draft/public transition, workflow attempt, image digests, archive hashes and final assets. Keep the tag immutable and pin for retries. If the pin fails, restore the hold, investigate and repeat qualification before deliberately changing pin/draft; do not bypass it.

## Remaining risk boundaries

- The two variables require deliberate ordering. Clearing the hold without first setting/checking the pin loses the exact-feed guarantee; tests/documentation now make this operational contract explicit.
- The pin binds changelog/source metadata, not byte-identical CI images. A full workflow rerun can pull updated base images, and local final bundle images are independently built. Record and qualify the actual offline image bytes; do not claim they equal GHCR digests unless actually compared.
- A new published release after preparation is handled by the pin during full re-preparation and by the publisher's final cumulative-history check. Manually rerunning only old merge jobs or manually publishing the draft bypasses the intended coordinator gate; do neither.
- The final tools do not independently validate metadata triplet or require final stage; the coordinator must compare their receipt/feed SHA to the pinned artifact and inspect stage. Package binding verifies script/guide bytes, not an entire arbitrary exported source tree by itself; retain the staging manifest and binary/image provenance as complementary evidence.
- The final guide is accurate for v0.9.0→v0.9.1: zero new SQL/environment defaults, auth preservation, explicit backups, no implicit down/credential reset. Its success language is conditional. Keep relative `docs/releases` links valid in delivered copies.
- Current remote observation: Release workflow active, no configured protected environments and no v0.9.1 Release existed at inspection; PR7 was draft with c019 head. This lane did not alter remote state.

## Verification

- `node --test scripts/changelog-workflow.test.mjs scripts/release-changelog.test.mjs scripts/generate-changelog.test.mjs`: **23passed,0failed,0skipped**; log `research/release-publication-hold-tests.log`.
- Actual workflow YAML parse, Node syntax and scoped diff checks passed.
- No heavy build, database test, browser execution or remote mutation occurred.

## Job rerun semantics verified

Read-only official documentation retrieval confirmed GitHub REST Actions workflow-runs, “Re-run a job from a workflow run”: **“Re-run a job and its dependent jobs in a workflow run.”** Endpoint is `POST /repos/{owner}/{repo}/actions/jobs/{job_id}/rerun`. Source: https://docs.github.com/en/rest/actions/workflow-runs#re-run-a-job-from-a-workflow-run . Installed `gh run rerun --help` independently documents `--job` and warns to use `.jobs[].databaseId` from `gh run view`, not a job number copied from a browser URL. No rerun endpoint was called.

A workflow graph regression proves that changelog has every consuming image build, merge and publisher as descendants, while verify is an ancestor. This makes the changelog-job rerun the preferred release continuation after qualification, avoiding another unchanged77-package verification without skipping the pin. Full rerun is still supported.
