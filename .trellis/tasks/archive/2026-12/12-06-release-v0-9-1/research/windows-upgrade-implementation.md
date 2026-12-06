# Windows stable-baseline acceptance implementation

## Change

The prior business acceptance always selected `0.5.2-rc.11.1`, ignoring `previous_tag`, and the updater independently hardcoded the old installer. The workflow now offers `windows_business_use_previous_release` (boolean, default false). Set it with business acceptance to select the exact stable release in `previous_tag`; the historical feature-capable default remains unchanged.

Both download routes publish one `PREVIOUS_INSTALLER_PATH` and `PREVIOUS_VERSION` only after checksum verification. Lifecycle and automatic-update acceptance consume those same values. Stable release validation rejects noncanonical SemVer tags, invalid/mismatched checksum filenames and altered installer bytes. No product runtime code or package dependencies changed.

## Files

- `.github/workflows/desktop-smoke.yml`
- `.github/RELEASING.md`
- `scripts/windows-candidate-version.test.mjs`
- `scripts/windows-previous-release.test.ps1` (new; must be included in the candidate commit)

## Verification

- `node --test scripts/windows-candidate-version.test.mjs apps/desktop/scripts/windows-collaboration-workflow.node-test.mjs`: 6 passed, zero skipped/failed. Log: `windows-contract-tests.log`.
- `pnpm --filter @multica/desktop exec vitest run scripts/windows-installer-smoke.test.mjs --maxWorkers=1`: 11 passed.
- New PowerShell fixture executes the actual workflow download/validation body with a synthetic `gh` boundary: 11 cases pass. Includes exact repository binding, paths with spaces, valid lowercase/text and uppercase/binary-marker checksums, mismatching bytes, wrong filename, extra checksum line, malformed digest, failed download, prerelease, leading-zero tag, newline tag and shell-text rejection. Invalid inputs publish no environment identity; invalid tags never reach the download. Log: `windows-previous-release-tests.log`.
- Same fixture against the original HEAD workflow in a temporary directory fails with `Incorrect verified baseline publication: valid` (exit 1), establishing regression sensitivity.
- Node syntax check, YAML parsing and scoped `git diff --check` pass. No TypeScript source changed; parent owns complete repository lint/typecheck run.

Portable official PowerShell 7.7.0 arm64 was downloaded outside the repository under `/Volumes/artisan/dev-cache/tmp/release-v0-9-1-pwsh`, with archive SHA256 `76449f078f30193fce9cdf6610b77fda14f4224cafcbdf230245ec0dab9ef10d` checked against the release checksum manifest. This is test tooling, not a project dependency. Local fixture execution establishes PowerShell logic, not native Windows installer acceptance.

## Required next execution

After committing and pushing the candidate, the coordinator can dispatch:

```bash
gh workflow run desktop-smoke.yml --repo yangshangwei/multica-0.4.37 \
  --ref <candidate-branch> \
  -f windows_acceptance=true -f windows_business_acceptance=true \
  -f windows_business_use_previous_release=true \
  -f candidate_version=0.9.1 -f previous_tag=v0.9.0 -f require_signed=false
```

No workflow was dispatched and no commit/push/publication performed by this lane. Actual v0.9.0 baseline capability, retained-state/native business journeys and installed updater must still pass on Windows; do not infer success from these contract checks. The old baseline remains available for existing callers. Signing and SmartScreen trust remain outside unsigned acceptance evidence.
