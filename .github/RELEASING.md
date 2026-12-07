# Release runbook

## Normal release

Release from a reviewed commit on `main` by creating and pushing a new semantic
version tag such as `v0.18.4`. The Release workflow intentionally has no manual
trigger: a tag push is the only event that can publish binaries, Homebrew
formulae, and container images.

The verification job runs the Go tests and `govulncheck` before any publishing
job starts. The vulnerability scan is fail-closed by default.

### Fork tags and imported upstream tags

Every build stamp — `make build`, the Desktop package, the CLI bundled into it,
and the release images — comes from `git describe --tags --match 'v[0-9]*'`,
which only walks the ancestry of the commit being built. A `v*` tag that points
at an upstream commit outside `main`'s history is therefore invisible to every
build and only makes the tag list lie about what is current.

- Create fork tags only on commits reachable from `main`. The first fork tag is
  `v0.4.44`; continue from there.
- Keep imported upstream tags under the `upstream-v<version>` prefix. Fetch the
  upstream remote with tags disabled so bare `v*` tags never come back:

  ```bash
  git config remote.upstream.tagOpt --no-tags
  git fetch upstream 'refs/tags/v*:refs/tags/upstream-v*'
  ```

- Never reuse or move an imported tag. A version number upstream already
  published is skipped, not reclaimed.
- Desktop auto-update requires monotonic versions, so a fork tag must be higher
  than any Desktop build already installed on the target deployment.

## Changelog artifacts and fork releases

The same tag push also generates a cumulative, deployment-owned changelog.
This checkout belongs to `yangshangwei/multicaEnhanced`; the official Multica
entry in its seed is attributed reference material. Imported upstream tags,
package versions, local bundles, and an `Unreleased` preview are not evidence
that this fork has published a release. Use a new fork tag; never reuse or move
an imported upstream tag.

The workflow runs under one repository-wide concurrency group, with active-run
cancellation disabled. History discovery, builds, and publication therefore
cannot race across two tags. GitHub can supersede a pending run; such a run has
not published a release.

1. `verify` runs the changelog fixture tests, release dependency-graph checks,
   existing Go tests, and the vulnerability gate.
2. `changelog` retrieves this repository's releases with the Actions token,
   including prereleases and excluding drafts. It validates the JSON, Markdown,
   and immutable metadata and chooses a cumulative history containing every
   prior publication. It does not use `/releases/latest`, which omits prerelease
   history. Only a successfully retrieved list with zero published releases
   permits bootstrap from the checked-in seed. Authentication, network, invalid
   metadata, missing assets, and conflicting histories fail the run.
3. Generation resolves the tag and ancestral base to immutable commits, emits
   `changelog.json`, `changelog.md`, and `changelog-metadata.json` once, and saves
   them in the `release-changelog` workflow artifact. Metadata includes the
   repository, tag, commit range, publication timestamp, and SHA-256 digests.
4. The backend and web builds download that exact artifact. The generated JSON
   is installed as the backend's embedded baseline before compilation. No build
   independently regenerates notes or invents a new timestamp.
5. `publish-changelog` requires verification and both image manifests to succeed.
   It checks the requested repository/tag against the built metadata and the
   current GitHub tag, then revalidates current published cumulative history
   before any remote write. It creates a draft in **this repository**, uploads all
   three artifacts, then publishes the Release with the generated Markdown body.
   It has no dependency on the upstream-only GoReleaser, Homebrew, Helm, or
   desktop-binary jobs. Those guards remain in place; these notes do not claim
   that a desktop installer was built.

A failed upload leaves a new Release as a draft. Retry the workflow for the
same tag after fixing the failure. If another release has published since that
tag's artifacts were built, rerunning only the failed publication job is
rejected before any mutation when those artifacts omit or conflict with current
history. Rerun full preparation and all builds so the published bytes remain
exactly the bytes used in the images; publication never regenerates notes.
Exact retries do not mutate an already
identical release. An older-version retry retains later stable/prerelease
history and does not replace a higher stable version's latest marker, even if
the older version is prepared later. A changed commit,
status, or immutable release content under an existing identity is rejected.
Do not delete old artifacts to force seed fallback; restore the verified
cumulative artifact before retrying instead.

The checked-in first-release base is the local ancestral marker
`f1c059edee4ec39d464915e9c9a83cf6c0c37925`. Higher, unrelated imported tags are
never selected as this fork's base. A deployment of these scripts in a different
fork needs its own attributed seed and explicit first-release base; the
generator intentionally refuses mixed-fork histories.

When an older first tag is rebuilt after a later tag has published, there may
still be no published ancestor for that older commit. Preparation then uses the
already-configured `--first-base`, verifies that it is an ancestor, and retains
the full downloaded history. This base selection never permits resetting
history to the seed. Existing ancestral publications still take precedence;
incomparable ancestral bases require an explicit `--base`.

### Hold a fork release until its exact offline package is qualified

For `yangshangwei/multicaEnhanced`, set repository variable
`RELEASE_HOLD_FOR_TAG` to the exact tag **before pushing that tag**. Matching
tags still run verification, changelog preparation and both image builds by
digest, but skip both image-manifest merge jobs. Their default dependency gate
also skips `publish-changelog`, so neither the named version/`latest` images nor
the GitHub Release are promoted. The Git tag and digest-addressed build images
can already exist; the hold is a publication gate, not private artifact storage.
It does not gate the upstream-only GoReleaser path in `multica-ai/multica`.

A second variable, `RELEASE_QUALIFIED_CHANGELOG`, has the form
`vX.Y.Z:<lowercase SHA-256 of changelog-metadata.json>`. It binds the preparation
to the exact feed, notes, commit, base and publication timestamp selected for
offline qualification. The check runs after `prepare` and before uploading the
artifact or building either image. A matching-tag digest mismatch or missing
metadata fails the run; malformed configured pins also fail. An unset pin, or
a valid pin for another tag, leaves normal release behavior unchanged. The pin
remains active after the hold is cleared.

Example sequence for v0.9.1, after all source/browser/native gates pass:

```bash
gh variable set RELEASE_HOLD_FOR_TAG --body v0.9.1 --repo yangshangwei/multicaEnhanced
gh variable get RELEASE_HOLD_FOR_TAG --repo yangshangwei/multicaEnhanced
# Create/push the immutable tag on the reviewed main commit only after confirming the hold.
```

1. Wait for the held run's `verify`, `changelog` and all backend/web digest builds
   to succeed. Confirm both merge jobs and `publish-changelog` are skipped.
   A successful held run is not a published release. Download its
   `release-changelog` artifact with `gh run download <run-id> --name
   release-changelog --dir <feed-dir> --repo yangshangwei/multicaEnhanced`.
2. Verify metadata repository/tag/full commit, feed/Markdown hashes and the
   matching cumulative release entry. Set the independent pin from those exact
   metadata bytes before proceeding:

   ```bash
   release_metadata_sha=$(shasum -a 256 <feed-dir>/changelog-metadata.json | awk '{print $1}')
   gh variable set RELEASE_QUALIFIED_CHANGELOG --body "v0.9.1:$release_metadata_sha" --repo yangshangwei/multicaEnhanced
   ```

3. While the hold remains set, create a matching **draft** with `--verify-tag`
   and `--target <full-commit>`, then upload all three exact changelog files.
   Verify `isDraft=true`, the exact target and the downloaded asset hashes.
   Do not use `--clobber` to replace unknown draft bytes or point the draft at
   the moving name `main`. If a draft already exists, inspect it first.

   ```bash
   gh release create v0.9.1 --draft --verify-tag --target <full-commit> \
     --title 'Multica v0.9.1' --notes-file <feed-dir>/changelog.md \
     --repo yangshangwei/multicaEnhanced
   gh release upload v0.9.1 <feed-dir>/changelog.json <feed-dir>/changelog.md \
     <feed-dir>/changelog-metadata.json --repo yangshangwei/multicaEnhanced
   ```

4. Build the final offline archive from immutable tag-source bytes with explicit
   `VERSION=v0.9.1`, full `COMMIT`, `--platform linux/amd64` and `--changelog`
   pointing to that downloaded JSON. Run the final upgrade/restart/backup-restore
   rehearsal on the exact packaged images, verify packaged guides and SQL/config
   inventories, and hash the final archives. Upload only the public release
   deliverables to the still-draft release (qualified Linux upgrade archive and
   `.sha256`, exact accepted Windows installer, `.sha256`, `.blockmap`,
   `latest*.yml` / `download.json`, the single `multica-<tag>-upgrade-docs.zip`
   bundle if shipped, and a `SHA256SUMS` covering only the published release
   assets). Keep QA/verification JSON reports, SQL/config inventories, audit
   logs, and loose Markdown guides in GitHub Actions artifacts or internal
   release archive storage instead of attaching them to the GitHub Release.
   Verify draft asset names, sizes and digests before release.
5. Only after these gates pass, delete `RELEASE_HOLD_FOR_TAG`, **retain
   `RELEASE_QUALIFIED_CHANGELOG`**, and rerun the held run from its `changelog`
   job. GitHub's [job rerun endpoint](https://docs.github.com/en/rest/actions/workflow-runs#re-run-a-job-from-a-workflow-run)
   reruns that job and its dependent jobs, so preparation/pin, both image builds,
   merges and publication run again while the same immutable run's successful
   `verify` result is retained. Select the job's `databaseId`, not a job number
   copied from its browser URL:

   ```bash
   release_changelog_job=$(gh run view <run-id> --json jobs --jq '.jobs[] | select(.name == "changelog") | .databaseId' --repo yangshangwei/multicaEnhanced)
   gh run rerun <run-id> --job "$release_changelog_job" --repo yangshangwei/multicaEnhanced
   ```

   Require exactly one completed successful `changelog` job and confirm the
   run still names the qualified tag/full SHA before rerunning. A complete
   `gh run rerun <run-id>` remains a valid fallback. Do not select only a merge
   or publish job, and do not use `--failed`: preparation and its pin check
   must run again. The helper reads
   the draft's verified metadata and reuses `published_at`; with unchanged
   history and tag, the generated feed, notes and metadata are byte-identical.
   `generated_at` is derived from that timestamp and the prior history, not a
   new wall-clock sample. Any history/content drift fails the independent pin
   before image builds or promotion.
6. Monitor through both manifest merges and final publication. Download the
   second run's triplet and published assets to fresh directories and compare
   them with the qualified bytes. The publisher leaves other uploaded assets
   intact and revalidates current published history before changing the draft
   to public. Keep the tag immutable and retain the tag-scoped pin for retries.

Precreating a draft alone does **not** hold publication: the existing publisher
finishes by setting `draft=false`. Cancelling a run after the feed appears is
also a race, not a gate. Local-only tag preparation is insufficient because
`prepare` verifies that the remote tag resolves to the same full commit. If the
pin rejects a later re-preparation, restore the hold, investigate history drift,
and repeat package qualification before deliberately updating the pin/draft;
never clear the pin just to get a green workflow.

### Public GitHub Release asset scope

Keep the public GitHub Release asset list concise and user-facing. Only attach:

- **Installers & archives**: e.g. `multica-desktop-<version>-<os>-<arch>.exe`,
  `multica-server-upgrade-<tag>-linux-amd64.tar.gz`, and (when shipped) one
  consolidated `multica-<tag>-upgrade-docs.zip`.
- **Checksums**: per-archive `.sha256` sidecars required by automation (such as
  `desktop-smoke.yml`) and a single `SHA256SUMS` file listing only the assets
  actually attached to the Release.
- **Desktop updater metadata**: `latest*.yml`, `.blockmap`, and `download.json`.
- **Cumulative changelog triplet**: `changelog.json`, `changelog.md`, and
  `changelog-metadata.json` (required by `scripts/release-changelog.mjs` for
  subsequent releases).

Do **not** attach internal QA/verification reports (`*-verification.json`,
`qualification-status.json`, `QA-COVERAGE-*.md`, `RELEASE-VERIFICATION.json`,
`RELEASE-ASSETS.json`, `*-INVENTORY-*.json`, etc.) or duplicate loose Markdown
guides (`README*.md`, `RELEASE-NOTES-*.md`, `CONFIG-CHANGES-*.md`,
`SQL-AUDIT-*.md`, `offline-upgrade*.md`, `desktop-intranet-update-runbook*.md`).
Put user-facing notes in the Release body, bundle offline docs inside
`multica-<tag>-upgrade-docs.zip`, and keep verification evidence in GitHub
Actions workflow artifacts or internal archive storage.

## Windows desktop verification

Fork tag publication does not run the upstream-only Desktop release job. Use
the existing manual smoke workflow to build installers for the selected ref:

```bash
gh workflow run desktop-smoke.yml --ref v0.4.46 --repo yangshangwei/multicaEnhanced
```

Its Windows job builds x64, ia32 and arm64 in one packaging invocation, with
separate `dist/win-<arch>` directories. It silently installs x64 and ia32 into
fresh runner temp directories and runs only each bundled
`multica.exe version --output json`. The ia32 check runs through Windows' native
32-bit compatibility support on the x64 runner. It checks both installed PE
architectures, matching versions, and the installer's SHA-256 before uploading
`desktop-win`. Inspect both `windows-x64-installer-verification` and
`windows-ia32-installer-verification` even when the job fails. The arm64 package
is built but not installed by this job. These are installer and CLI checks;
they do not exercise the Windows GUI or models.

Windows x86 means the `windows-ia32.exe` package: both `Multica.exe` and the
bundled CLI must be 32-bit PE machine `0x14c`, and the CLI reports `arch: 386`.
The existing `windows-x64.exe` package is x86-64, with PE machine `0x8664` and
CLI `arch: amd64`. The NSIS installer loader itself is not evidence of the
application's architecture. macOS and Linux ia32 targets remain unsupported.

The build uses `--publish never`; upload verified files explicitly to this fork,
never through the upstream electron-builder publish configuration. A subsequent
`package.mjs` invocation clears `dist`, so preserve outputs before starting one.

For native Windows x64 installed lifecycle, business flows, retained-state upgrade
and automatic-update acceptance, dispatch the acceptance job with the version
that will be delivered:

```bash
gh workflow run desktop-smoke.yml --ref codex/projects-p1 \
  --repo yangshangwei/multicaEnhanced \
  -f windows_acceptance=true -f windows_business_acceptance=true \
  -f candidate_version=0.6.0
```

`candidate_version` is optional and only affects the Windows acceptance job.
An empty value keeps the existing unique `0.5.3-rc.<run_number>.<run_attempt>`
default. Explicit values use the packaging script's SemVer validator before
building; an optional leading `v` is removed. The normalized
`MULTICA_DESKTOP_VERSION` is shared by the installer, bundled CLI, installed
lifecycle checks and updater acceptance. Keep the candidate newer than its
upgrade baseline. The workflow still uses `--publish never`; download
`windows-x64-accepted-candidate` and `windows-x64-acceptance-evidence`, inspect the
reports, and publish those exact verified bytes rather than rebuilding them.

Business acceptance defaults to the checksum-pinned, feature-capable
`0.5.2-rc.11.1` baseline from run `36996436086`. To exercise a specific stable
release instead, set `windows_business_use_previous_release=true` together with
`windows_business_acceptance=true` and `previous_tag`. For example:

```bash
gh workflow run desktop-smoke.yml --ref <reviewed-candidate-branch> \
  --repo yangshangwei/multicaEnhanced \
  -f windows_acceptance=true -f windows_business_acceptance=true \
  -f windows_business_use_previous_release=true \
  -f candidate_version=0.9.1 -f previous_tag=v0.9.0
```

The stable baseline must have an exact versioned Windows x64 installer and its
`.sha256` sidecar in this repository's release. The workflow validates the tag,
checksum filename and bytes before sharing one installer path/version with both
lifecycle and automatic-update acceptance. The actual baseline journey must
create password, managed-identity and retained business state successfully;
choosing a newer version does not prove capability. Without this explicit option,
`previous_tag` continues to apply only when business acceptance is disabled.
`require_signed=true` additionally requires valid Windows signatures; the default
unsigned build does not prove signing or SmartScreen trust.

## Writing public notes

The generator includes merged non-merge commits, meaningful Conventional
Commits, and legacy intent-style subjects. It omits routine `docs`, `test`,
`chore`, `build`, and `ci` subjects, including scoped forms. `feat` becomes
Features, `fix` becomes Fixes, and `perf` becomes Improvements. Other meaningful
subjects remain visible under Other.

Use native Git trailers to supply public wording or an explicit category:

```text
feat(changelog): Keep deployed clients informed

Release-note: See newly published updates without reopening the app
Changelog: improvements
```

Categories are `features`, `improvements`, `fixes`, and `other`.
`Changelog: skip` suppresses a commit. Invalid, empty, duplicate, or conflicting
overrides fail with the relevant commit ID. A public note overrides the default
housekeeping filter. Notes are plain text; Markdown output escapes formatting
and HTML rather than interpreting commit text as commands or markup.

## Local generation and cumulative history

Node 22 and Git are needed on the generation/build machine. `--history` is
required, even for the first release. Keep the previous published cumulative
JSON as the next input; never reset a later release to the seed.

For an unpublished review of this checkout's frozen inspected range:

```bash
node scripts/generate-changelog.mjs \
  --ref 719cb82d02c1ff80b80e094ba39ffd0f040950a5 \
  --base f1c059edee4ec39d464915e9c9a83cf6c0c37925 \
  --history server/internal/changelog/content/changelog.json \
  --repository yangshangwei/multicaEnhanced \
  --version Unreleased --status unreleased \
  --output /tmp/multica-changelog.json --markdown /tmp/multica-changelog.md
```

Preview reads committed Git objects and ignores dirty worktree bytes. Published
generation requires a clean tracked tree, an immutable full commit or tag, a
`vX.Y.Z[-suffix]` version, and an explicit stable `--published-at` RFC3339 value.
Use `--status prerelease` for suffixed versions. After the first release, omit
`--base` to select the unique nearest ancestral published/prerelease commit;
incomparable histories require an explicit ancestral base.

The JSON has a 2 MiB maximum, strict schema version 1, unique source/repository/
version identities, and one fork repository. Oversized or invalid histories
are rejected without dropping older entries. Release generation removes a
covered preview but preserves genuinely later preview work.

## Delivering notes to an intranet or offline deployment

The runtime API reads a configured local file; it does not call GitHub. A
disconnected server learns about a release when its artifact reaches that
deployment through the existing transfer process. Existing and newly installed
clients then read the same history from their configured authenticated API.

Carry the generated cumulative file with an existing package command:

```bash
bash scripts/offline-bundle.sh --changelog /path/to/changelog.json
bash scripts/build-offline-upgrade.sh --changelog /path/to/changelog.json
bash scripts/offline-installer.sh --desktop-target win-x64 \
  --changelog /path/to/changelog.json
```

`CHANGELOG_ARTIFACT` is the equivalent build environment setting. With neither
override, the current attributed embedded seed is carried unchanged; its local
preview stays unpublished. The builder validates/stages the file under its own
temporary `.changelog-build/` directory, passes it as `CHANGELOG_ARTIFACT_PATH`
to the Docker build, copies the exact bytes into the package, and removes its
temporary stage on exit. It never rewrites the source seed.

Each package contains `changelog/changelog.json`, `install-changelog.sh`, and
all required publisher modules under `scripts/`. On the offline server, load
the bundled images, prepare `.env` as described by the package README, then run:

```bash
bash install-changelog.sh --deployment-dir /srv/multica
docker compose --project-directory /srv/multica --env-file /srv/multica/.env \
  -f docker-compose.selfhost.yml up -d --pull never
```

For an existing installation, `offline-upgrade.sh --deployment-dir /srv/multica`
performs this handoff after image import and backups and before recreating
services. Its backup keeps the original `.env`.

The installer uses Node in the already-loaded frontend image with
`docker run --pull never --network none --entrypoint node --user UID:GID`.
The target needs Docker and Compose, **not a host Node installation**. It uses
structured Compose JSON to resolve paths; an initial container reads that JSON
through stdin without bind mounts and rejects complete CR/LF-containing paths
before creating host directories. It then uses directory mounts and checks
write access by staging flushed temporary files. Literal double quotes and
commas in package, deployment, or feed paths are preserved by CSV-encoding each
Docker mount source. The installer persists only these two settings while
preserving unrelated `.env` values:

```dotenv
CHANGELOG_FILE='/app/data/changelog/changelog.json'
CHANGELOG_DIRECTORY='/srv/multica/changelog'
```

An existing custom `CHANGELOG_DIRECTORY` is resolved relative to the deployment
and retained as an absolute path. An incompatible nonempty `CHANGELOG_FILE`
fails with an explanation. Never bind-mount only `changelog.json`: atomic
replacement requires mounting its containing directory so the server opens the
new inode.

For later feed-only updates on a Node-equipped operator machine, use the same
standalone publisher against the mounted directory:

```bash
node scripts/publish-changelog.mjs --input /path/to/changelog.json \
  --destination /srv/multica/changelog/changelog.json
```

For a target without Node, replace the package's incoming
`changelog/changelog.json` with the new cumulative artifact and rerun
`install-changelog.sh --deployment-dir /srv/multica --web-image multica-web:dev`
using its already-loaded frontend tag. No server restart is needed once the
mount and `CHANGELOG_FILE` are active. Reopen or refresh Help → Changelog;
an already-active reader also checks every 60 seconds.

Validation, staging, or image-execution failures leave the previous feed and
configuration untouched. If configuration finalization fails after feed rename,
the installer restores the old feed. If the filesystem also prevents rollback,
it reports that explicitly; restore the deployment backup/last cumulative file
before retrying. Keep the successful JSON as the next generation's `--history`.
The API preserves its last valid content with a visible stale warning when a
configured file later becomes missing or invalid.

Focused verification commands:

```bash
node --test scripts/*changelog*.test.mjs
# Optional real-container smoke: requires an already-loaded frontend image.
MULTICA_RUN_DOCKER_CHANGELOG_SMOKE=1 node --test scripts/offline-changelog.test.mjs
```

### Delivering Desktop updates to an intranet deployment

Installed Desktops check the publish feed compiled into the package. A
deployment that ships its own Desktop builds points them at a static directory
instead by setting `updateUrl` in each client's `~/.multica/desktop.json`
(see the Desktop documentation). The directory serves the packaging output
unchanged; nothing is renamed:

```text
<updateUrl>/
  latest.yml                                    # Windows x64 metadata
  latest-ia32.yml                               # Windows x86 / ia32 metadata
  latest-arm64.yml                              # Windows arm64 metadata
  multica-desktop-<version>-windows-<arch>.exe
  multica-desktop-<version>-windows-<arch>.exe.blockmap
  latest-mac.yml                                # macOS arm64 metadata
  latest-x64-mac.yml                            # macOS x64 metadata
  multica-desktop-<version>-mac-<arch>.zip
  multica-desktop-<version>-mac-<arch>.zip.blockmap
  latest-linux.yml                              # Linux x64 metadata
  latest-linux-arm64.yml                        # Linux arm64 metadata
  multica-desktop-<version>-linux-<arch>.AppImage
```

Copy the new version's files in, then replace the `latest*.yml` files last so a
client never reads metadata for an installer that is not there yet. Keep the
previous version's `.blockmap` alongside the new one; electron-updater uses it
for differential downloads. Clients poll hourly and on startup, download in the
background, and install on the next quit.

`updateUrl` only takes effect when `desktop.json` parses. A client whose file
is invalid shows the configuration error and, because no configuration was
loaded, falls back to the feed compiled into the package. On an intranet that
fallback fails harmlessly, but a machine with internet access would check the
upstream release feed, so fix the file rather than leaving it broken.

## Emergency vulnerability-scan bypass

Use the bypass only when `govulncheck` itself or its live vulnerability database
is unavailable, or when maintainers have documented a confirmed false positive
that blocks an urgent release. Never use it to publish a release with an
unresolved reachable vulnerability.

1. Record the reason and maintainer approval in the release issue or pull
   request, and confirm no other release is in progress.
2. In **Settings → Secrets and variables → Actions → Variables**, set the
   repository variable `ALLOW_VULN_BYPASS_FOR_TAG` to the exact release tag,
   for example `v0.18.4`.
3. Re-run the failed Release workflow for that tag. A different tag, an empty
   value, or any typo keeps the scan enabled.
4. Confirm the verification log contains the explicit bypass warning and retain
   the workflow URL in the incident record.
5. Delete `ALLOW_VULN_BYPASS_FOR_TAG` immediately after the release run
   completes. The tag-scoped value prevents a concurrent release with another
   tag from inheriting the bypass.

Every Go binary retains its compiler version in the standard Go build metadata;
use `go version -m <binary>` when auditing a downloaded release artifact.
