# Research: Windows x64 v0.9.1 release acceptance

- Query: Build and validate the exact Windows x64 v0.9.1 installer, including upgrade from v0.9.0.
- Scope: Mixed; repository inspection and read-only GitHub queries.
- Date: 2026-12-06 (Asia/Shanghai)
- Status: Research only. No builds, workflow dispatch, publication, product changes or git operations.

## Findings

### Release topology

`.github/RELEASING.md` requires a semantic tag on reviewed main. The fork release workflow publishes cumulative changelog and images but skips Desktop: `.github/workflows/release.yml:186` restricts the release job to upstream, and Desktop depends on it at line 553. Use manual `desktop-smoke.yml`, then explicitly upload accepted bytes to this fork. Do not remove the guard or run electron-builder publish-always: `apps/desktop/electron-builder.yml:131` still names upstream. Actions is enabled and gh has repository/workflow access. No v0.9.1 release exists yet (query returned 404).

### Published baseline

- Release: https://github.com/yangshangwei/multica-0.4.37/releases/tag/v0.9.0
- Stable, published 2026-12-05T08:04:21Z.
- Commit: `7c9e6bf2c045a28787c86a24954c429113847fdb`.
- Installer: `multica-desktop-0.9.0-windows-x64.exe`, 181366151 bytes, asset ID 836040910.
- Installer SHA-256: `62f1fbd77e7c972e66d813b85c5e4594f7576adb6ef9961b07d0561b1bdcd392`.
- Blockmap SHA-256: `b5d6b0558ee0ef3f8c9bf4a0ad8215da3e8796c5bbd5269a6d6c0fea4a56b15e`.
- latest.yml SHA-256: `6cd87f5c8b0f82ae26a8795fd976917aa17ea8e92bb6b2fb265d062e0ae5cfb2`.
- download.json SHA-256: `fa87cece4fd240f8a5fdba5f6525d5777638652b66175ccd6ea10bf25b8f67f3`.
- Installer SHA-256 sidecar is present as a release asset.
- Successful native run: https://github.com/yangshangwei/multica-0.4.37/actions/runs/47489005629
- Accepted candidate artifact ID 15919842609, archive digest `sha256:ca4b55093d3815260b3def3eafa06d39d3e732e3212d264727a5d1aba48b14b6`.
- Evidence artifact ID 15919413653, archive digest `sha256:849b8bffa2c43551cd9c1f6bc43e028a455b4eea8ce353866c5559726adeff9a`.
- Both artifacts expire 2027-03-05T06:27:19Z.

Local historical evidence: `dist/release/v0.9.0/windows-verification.json`, `windows-cli-provenance.json`, `windows-payload-verification.json`, `BUILD-VERIFICATION-v0.9.0.zh-CN.md`. It proves v0.8.9→v0.9.0 lifecycle and native tests. It explicitly excludes GUI business, retained business state and automatic updates. GitHub step inspection confirms those were skipped.

### Native workflow

`.github/workflows/desktop-smoke.yml:125` runs on disposable hosted Windows with a 45-minute budget, Node 22 and Go 1.26.x. Candidate version is validated/normalized at 157–163 and shared by Desktop and bundled CLI. Packaging at line 222 is `node scripts/package.mjs --win --x64 --publish never`.

Before packaging it runs fixture/PowerShell contracts, ticket tests, three concurrent-publication repetitions, 16 named native managed tests and 20 identity-concurrency repetitions. JSON event verification rejects missing/skipped cases (164–219). Evidence always uploads; accepted candidate uploads only after success (280–309).

`accept-windows-installer.ps1:117` checks installed PE headers of Desktop and CLI for machine 0x8664. Lines 130–175 verify version/registration and execute installed bundled CLI version JSON. Lines 251–283 exercise previous install, upgrade, uninstall, reinstall and final uninstall. Business mode adds real GUI and protocol-registration ownership tests. `package.mjs:398` deletes apps/desktop/dist each invocation: preserve accepted bytes in a separate delivery folder and never rebuild while reusing earlier acceptance claims.

### Critical gap: business mode ignores previous_tag

- With business=false, workflow lines 236–253 download the stable previous_tag EXE plus checksum sidecar and validate SHA-256.
- With business=true, lines 223–235 always download 0.5.2-rc.11.1 from run 36996436086, ignoring previous_tag.
- Updater lines 274–275 independently hardcode that same old version/path.
- Consequently business=true plus previous_tag=v0.9.0 DOES NOT test v0.9.0 business/updater upgrade.
- Old baseline artifact 11222590689 is still available until 2026-12-31T10:36:55Z, expected EXE SHA-256 `f0b5a5eeded51fa7d1336bd2b46975a0c9ddc6d2292cebba457fd0b6e090fd47`.

Recommended bounded implementation: retain historical default for existing callers, add explicit stable-release business baseline selection, and route lifecycle/updater through the same checksum-verified previous version/path. Cover selector, invalid tag/checksum and both consumers. Run actual v0.9.0 baseline password login, managed enrollment, completed and queued task setup before candidate upgrade; version number alone does not prove capability.

No-edit alternative is lifecycle from v0.9.0 plus business from 0.5.2 in separate runs, honestly reporting distinct baselines. It does not prove complete v0.9.0 business/updater acceptance, and separate builds produce different EXE hashes.

### Business harness

`windows-business.mjs:153` verifies backend PID/source SHA; 156–167 create synthetic user/admin/workspace; 172–183 launch unchanged installed packaged Electron with owned home/userData and record EXE hash; 184–210 test UI login and retained session/config/identity; 213–234 preserve completed work and execute a queued task once. Later steps test new work, admin cancellation and provider-process exit.

`windows-business-server.ps1:7` requires hosted Windows, creates isolated PostgreSQL and verifies database/data-directory ownership before migration (69–79), builds backend/deterministic provider (84–89), uses password+managed/admin mode. Private runtime data stays below RUNNER_TEMP and must not upload. No real paid-model accounts are required. The harness has older agent/task contracts; execute it and resolve actual drift without weakening assertions. Research cannot establish it passes.

`windows-update-acceptance.ps1:36` requires a larger numeric version, installs prior EXE, drives actual installed updater and validates cleanup. HTTP downloads alone are not this acceptance.

### Safe coordinator command sequence

Use a remote branch at the frozen reviewed candidate before publishing a release tag. Existing lifecycle-only dispatch:

```bash
gh workflow run desktop-smoke.yml --repo yangshangwei/multica-0.4.37 \
  --ref <candidate-branch> \
  -f windows_acceptance=true -f windows_business_acceptance=false \
  -f candidate_version=0.9.1 -f previous_tag=v0.9.0 -f require_signed=false
```

For complete baseline coverage, implement explicit stable selection first, then business=true with that selector. Do not mistake the existing business=true route for v0.9.0 acceptance.

```bash
gh run view <run-id> --repo yangshangwei/multica-0.4.37 \
  --json headSha,status,conclusion,jobs,url
gh run download <run-id> --repo yangshangwei/multica-0.4.37 \
  --name windows-x64-acceptance-evidence --dir <task-evidence-dir>
gh run download <run-id> --repo yangshangwei/multica-0.4.37 \
  --name windows-x64-accepted-candidate --dir <task-candidate-dir>
node apps/desktop/scripts/update-artifacts.mjs collect \
  --source <directory-containing-latest.yml> \
  --destination dist/release/v0.9.1/windows-x64
```

Verify run headSha, all mandatory steps, report status and exact EXE SHA-256. The collector validates metadata references, sizes and SHA-512; preserves EXE/blockmap/YAML and generates download.json. Deliver four files, SHA-256 manifest, acceptance report and upgrade documentation. Only after gates and the tag-triggered Release succeed, explicitly upload these exact verified assets to the fork. Do not overwrite same-name/different-byte assets.

### Signing and configuration

Existing policy is unsigned (`CSC_IDENTITY_AUTO_DISCOVERY=false`). `require_signed=true` additionally demands valid Authenticode for both installers and installed Desktop (`accept-windows-installer.ps1:144,246`). v0.9.0 is unsigned, so enabling this without a changed signing plan would intentionally fail baseline validation. Signing credentials were not inspected. State unsigned status; native execution does not establish SmartScreen, customer permissions or offline certificate trust.

Preserve `%USERPROFILE%\.multica\desktop.json`, including unknown fields, server URLs and custom updateUrl; preserve device identity and session data. `.trellis/spec/desktop/frontend/intranet-updates.md` specifies default generic update URL `http://<api-host>:18080/desktop`, explicit source preservation, no checks without business config, and no automatic downgrade. Upgrade retains server authentication mode: desktop installation cannot switch device/password mode or enable platform administrator access.

`docs/desktop-intranet-update-runbook.zh-CN.md:279` documents explicit version packaging/collection; 289 forbids upstream publication and requires accepted bytes; 497 records source/signing/evidence; 512–521 lists final delivery checks. Its version examples/header still say 0.8.8. Update version-specific release documentation for v0.9.1 and link/retain the authentication/account migration instructions from `docs/offline-upgrade.zh-CN.md`.

### Files found and related specs

- `.github/RELEASING.md`: release topology, immutable feed and Windows workflows.
- `.github/workflows/desktop-smoke.yml`: native build/lifecycle/business/updater jobs.
- `.github/workflows/release.yml`: tag publication and upstream-only Desktop dependency.
- `apps/desktop/scripts/package.mjs`: SemVer override, architecture and output cleanup.
- `apps/desktop/scripts/accept-windows-installer.ps1`: native lifecycle and PE checks.
- `apps/desktop/scripts/windows-business.mjs`: retained-state business journey.
- `apps/desktop/scripts/windows-business-server.ps1`: isolated Windows PostgreSQL/backend.
- `apps/desktop/scripts/windows-update-acceptance.ps1`: installed updater and cleanup.
- `apps/desktop/scripts/update-artifacts.mjs`: preserve bytes, checksum validation, download projection.
- `scripts/windows-candidate-version.test.mjs`: workflow candidate-version contracts.
- `apps/desktop/scripts/windows-collaboration-workflow.node-test.mjs`: workflow isolation contracts.
- `.trellis/spec/desktop/frontend/intranet-updates.md`: provenance, collection/publication, installed validation.
- `.trellis/spec/guides/changelog-release-flow.md`: immutable publication and authentication delivery.
- `.trellis/spec/web/frontend/e2e-run-environment.md`: native/check allocation and production frontend.

## Caveats / Not Found

- The desktop intranet spec's `windows_collaboration_acceptance` paragraph is stale: current workflow has no such input. The workflow contract test explicitly preserves ordinary acceptance without shared AI producers. Do not dispatch an invented input.
- All old acceptance is historical; this research provides no v0.9.1 execution evidence.
- Business harness capability with v0.9.0 and current backend remains unverified; it must be exercised.
- Scope does not establish signatures, SmartScreen, customer intranet hardware or real paid-provider model correctness.
- An attempted historical task path was absent; evidence was found in the real `dist/release/v0.9.0` directory instead. No deleted archives were restored or modified.
