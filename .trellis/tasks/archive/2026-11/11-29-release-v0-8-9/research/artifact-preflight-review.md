# v0.8.9 artifact preflight review

Result: **PASS for the current preflight scope. Final release acceptance remains pending.**

Reviewed at 2026-11-29T15:38:13Z against frozen source `b22bec26b71a1977d942313298c8b169cd622f6c` and baseline `d2c9240eaf9f768446faba93cac625bd63e9cf53`. Scope includes the current 24 public delivery files and the three root-owned inventory/publication verifiers. No native build, GUI, server acceptance, GitHub mutation, tag change or source modification was performed by this reviewer. The only file written by this reviewer is this record.

## Findings resolved

- `publish-assets.py` originally admitted overall Actions success without proving the live vulnerability step ran. A tag-scoped emergency bypass can also produce overall success. Reported to the parent; the parent added `verify_release_jobs` before publication mutations. The final helper requires the complete job inventory, successful verify/changelog/backend manifest/web manifest/publisher jobs, successful `Scan Go vulnerabilities`, and a skipped emergency-bypass step.
- Independently executed the corrected admission function against complete synthetic evidence, then confirmed rejection of six unsafe cases: skipped scan, active bypass, absent scan proof, skipped image manifest, partial job page and unfinished publisher. These checks used local synthetic dictionaries and performed no remote action.
- Independently confirmed existing-asset checks accept identical content and reject non-uploaded state, wrong size and a conflicting digest. The uploader has no clobber argument and reads remote state after an uncertain upload result before considering that file accepted.

## Artifact and source verification

- All four Windows updater artifact SHA256 values match the public native report. The original installer remains 181,995,607 bytes with SHA256 `595a0987dfa183bde4384524402fdecfbd40d6e402c3ef2ea20abe8267cf27ee`.
- Recomputed the entire EXE SHA512 and checked both YAML digest fields, version, installer references and size. `download.json` exactly projects the same version/file/size/platform/architecture.
- The standalone Windows CLI ZIP passes CRC checks. Its sole `multica.exe` has PE machine `0x8664` and SHA256 `ada2148f5327532e7803f10199b38d4f85c9e62532a2c0957809f779c61c4fed`, equal to the native installer payload and the separate CLI provenance record. All present per-file `.sha256` files match their artifacts.
- All five public Windows evidence digests match the current native binding, extracted-payload audit, HTTP report, browser report and download-service source comparison. The five copied supporting guides equal the fixed source blobs byte for byte.
- Independently read and hashed all 3,800 runtime SQL blobs across both Git commits using `git cat-file --batch`. Both inventories cover all 1,900 files under `server/migrations/` and `server/pkg/db/queries/`. All 877 up/down pairs are unchanged; only `agent.sql` and `comment.sql` application queries differ. The source checksum text agrees with every inventory entry.
- An initial repository-wide SQL enumeration also counted eight files under archived Trellis research. These are outside the runtime inventory, are unchanged between the two commits, and do not indicate a missing runtime SQL entry. No inventory or product file was changed to accommodate that observation.
- Each of the 17 configuration/guide inventory entries matches its recorded size and SHA256 in both immutable commits. The complete configured deployment/script/platform scope has no changed paths.
- Parsed every current public JSON document and the three verifier Python ASTs. Scanned 21 public text files against 18 distinct synthetic fixture credentials plus native token/JWT/private-key patterns; no matches were found. Raw private fixture documents were not copied into public output.

## Documentation and claims

The new SQL audit correctly separates compiled queries from operator migrations and explains that source checksum paths do not refer to the offline runtime archive. The modified configuration supplement distinguishes unchanged committed Dockerfiles from the recorded local build-only heap exception. Final runtime `NODE_OPTIONS` absence is a required pending measurement, not a preflight claim.

Version-specific instructions preserve authentication choice, deployment UUID, secrets, Compose project and overlay order, old installer/blockmap and administrator download configuration. They distinguish the historical generic v0.6.7-to-v0.8.8 guides from this v0.8.8-to-v0.8.9 delta. Saved squad/leader/role/skill instructions require explicit updates; updating template provenance alone is not represented as migration.

Windows proof remains limited to the selected native install/overwrite-upgrade/reinstall and knowledge-OFF collaboration path. The report explicitly does not claim pre-upgrade business-state retention, installed automatic update, differential update, Authenticode/SmartScreen trust, Namespace, paid-provider or customer-host acceptance.

## Lint, type checking and tests

- Lint/type checking: independently queried frozen-source CI `46270690528`; `frontend-build` and its `Build, type check, and lint` step completed successfully at the exact commit. No unchanged-source broad suite was duplicated locally for this artifact-only review.
- Tests: the same CI confirms `frontend-test` and `backend-tests` success. Independently queried Windows run `46271476253`: exact source, overall success, native installer lifecycle success and accepted-candidate upload success. Its installed automatic-update step is skipped, consistently with the public limitation.
- Local review checks: Python ASTs, 3,800 SQL blob hashes, 34 immutable config/guide blob comparisons, ZIP CRC/PE/hash, updater metadata/hash/projection, supporting guide/evidence binding, privacy scan, six negative admission cases and three conflict cases all passed.

## Pending final gates

1. Release `46276449159` must finish with the actual live vulnerability scan and required manifests/publication successful. Retrieve its unique cumulative changelog once and retain those exact bytes.
2. Build/seal the formal Linux amd64 archive with the exact CI feed. Verify saved-image/blob/binary architecture, the build-only recipe hashes and absence of runtime `NODE_OPTIONS`.
3. Complete source-bound actual v0.8.8 password/device retained-data upgrades, fresh installation, ledger/schema/restart/failure/backup recovery checks and owned-resource cleanup. Review final server receipts and the final archive bytes.
4. Populate the final `build-source.json` recipe exception and other measured metadata. Produce final verification documentation and complete `SHA256SUMS.txt`; recheck changed public files and absence of private material.
5. Perform final independent artifact review, upload only nonconflicting exact files, and verify complete GitHub/local asset names, byte lengths and SHA256 equality. A preflight pass is not evidence that publication or these remaining runtime gates passed.

No additional product or shared-spec change is required by this preflight review; the existing changelog/offline-delivery contracts already cover the resolved publication gate.

## Reviewed verifier hashes

```json
{
  "prepare-sql-inventory.py": "9c859958e7de5eb5f20c8540f36e376084b96c37e7c8562b01e894a4d13ad2d1",
  "publish-assets.py": "523a868fee2a56603c4ef62efb328154c0a87fb3f5e666cbd8dfe21567b5fc33",
  "verify-remote.py": "518272289eb08360174e02e79ad01d0376451c6ceb5c89c2f4dba285f4f64046"
}
```
