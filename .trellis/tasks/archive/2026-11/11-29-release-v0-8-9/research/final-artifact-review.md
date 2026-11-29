# v0.8.9 final artifact review

Result: **PASS for all 39 actual prepublication payloads and their completed scoped acceptance. No blocking findings or artifact edits.**

This is the independent final payload review gate for source `b22bec26b71a1977d942313298c8b169cd622f6c`, baseline `d2c9240eaf9f768446faba93cac625bd63e9cf53`. Reviewed after server acceptance, cleanup, toolchain inspection and public report generation completed on 2026-11-29 UTC / 2026-11-30 Asia/Shanghai. The only reviewer-written file is this record. No product source, public payload, runtime, tag, workflow or GitHub asset was modified.

The final receipt and checksum manifest deliberately follow actual payload upload and complete remote downloads. This payload review does **not** assert those future transfers or close the remaining online verification gates below.

## Findings

No blocking findings. No fixes required.

## Actual server archive and provenance

- Independently hashed the final 308,029,219-byte server archive: `b96ab594bb907364a4dc3ccbb02092226d9f728de03b27aede2ef54824e004df`. Inspected every entry; all 24 file sizes and SHA256 values match the package report. Exact root, unique paths, regular files/directories only, no traversal/links/devices/AppleDouble/private deployment files.
- Both packaged source guide copies match immutable `docs/offline-upgrade.zh-CN.md`. Packaged main/resource Compose files, env example, upgrade/changelog/admin tools match fixed Git source. The version-specific supplement equals the final public supplement, and packaged changelog equals exact CI/public feed bytes.
- Inner image archive SHA256 is `d31838b1ab65d7d7a8b72a91eca7535c052e3869a30f68ff64b912fe80d23d16`. Independently read and hashed all 47 content-addressed blobs. All three saved configs are Linux amd64, and their rootfs/runtime config equals explicit target-platform Docker inspection. Runtime `NODE_OPTIONS` is absent in every final saved image.
- Re-ran `go version -m` against all five final extracted ELF amd64 binaries and compared exact retained metadata/hashes: compiler `go1.26.11`. Linux standalone CLI archive has exactly the four expected safe entries and the unchanged backend-image CLI bytes. Final frontend inspection reports Node `v22.23.5`; base-reference, config and manifest identities remain explicitly distinguished.
- The recorded local Web build exception is confined to its build RUN heap setting; final saved runtime images confirm it did not add an environment variable. Public source/build reports disclose this exception rather than claiming a byte-identical local recipe. All eight server-lane copied public payloads match their original receipt sizes and hashes.

## Actual server acceptance and recovery

- Both actual v0.8.8 password and device upgrades pass with source/archive binding. Independently compared baseline and upgraded 877-row ledgers including timestamps: unchanged, migration delta zero. Identity/session/login, workspace/issue/upload, config/secrets/deployment UUID, overlays/templates/mounts/named volumes and separate-database backup restoration with old-app login are supported by actual private receipts.
- Password administration remains initialized; device mode remains legacy/device with initialization correctly skipped. Existing mode was preserved, not migrated implicitly.
- Fresh installation with signup disabled passes administrator initialization, 0600 single-link credential delivery, unchanged credential retry, first-password-change restrictions and authenticated administration checks. Password/device/fresh actual restart receipts pass and pre/post schema dumps match.
- Independently hashed all three final normalized schema dumps: `4e33496977c8ef2d63d8b5b7593d39b15b566564722a6b52872263514a9f29a9`. Fresh and both upgraded schemas match, with no invalid indexes. Actual extensions are pg_trgm 1.6, pgcrypto 1.3 and plpgsql 1.0; optional-extension branches are not claimed.
- Inspected actual injected-failure log and state: nonzero migration exit, injected SQL error, and API start marker absent. Failed and recovered 877-row ledgers match exactly. Omitted old migration `001_init` leaves 876 rows and actual `/healthz` status 503.
- Independently verified all 108 SQL observation query/result hashes and all 14 public server evidence digests. Source-bound image migration inventory contains all 1,754 expected files.
- Cleanup receipt passes. Independently queried Docker and found no containers, volumes or networks carrying the three owned Compose project labels, nor remaining temporary server containers with the dedicated acceptance owner label.
- An initial reviewer comparison invoked Go metadata with a relative binary path while the retained text used an absolute path; the filename prefix differed. Repeating with the canonical absolute path matched exactly. No product or artifact changes were made for that review-command issue.

## Windows, source inventories and documentation

- Recomputed all four Windows updater artifact SHA256 values and checked them against the native report; they remain the original accepted candidate bytes. EXE SHA256 is `595a0987dfa183bde4384524402fdecfbd40d6e402c3ef2ea20abe8267cf27ee`, 181,995,607 bytes. Rechecked standalone Windows CLI ZIP CRC, installed CLI SHA256 and PE machine `0x8664`. Prior two independent native/ASAR/HTTP/browser reviews remain applicable; no expensive ASAR extraction was repeated.
- Independently compared 3,834 immutable Git blob sizes/hashes: all 1,900 runtime SQL files at each source commit and 17 configuration files at each commit. Only compiled `agent.sql` and `comment.sql` queries differ; all 877 up/down pairs match. All 1,900 source SQL checksum entries agree with the source inventory.
- Read final build, configuration, SQL and source/CI reports against actual receipts. Authentication preservation, complete Compose overlay order, backup/restore limitations, historical generic-guide scope, saved squad/role/skill instruction updates and download-center preservation are described consistently. The local build-only heap exception and unchanged committed Dockerfiles are distinguished.
- Windows claims stay scoped to actual v0.8.8 native install/overwrite-upgrade/reinstall and knowledge-OFF collaboration. User business-state retention, installed automatic updater, differential update, signing/SmartScreen, Namespace, paid providers and customer hardware remain explicitly untested.
- Parsed all 16 current public JSON documents; scanned all 34 public text payloads against 25 distinct current fixture secret values and token/JWT/private-key patterns. No private credential material found. All present per-file `.sha256` files match actual artifacts.

## CI and review checks

- Independently queried actual Release `46276449159`: completed/success at the frozen commit; required changelog/manifests/publisher jobs succeed; actual `Scan Go vulnerabilities` succeeds and emergency bypass is skipped. Retained actual verify summary records 77 Go package pass lines and no vulnerabilities.
- All three published changelog assets match exact CI/public byte lengths and SHA256 values. Cumulative feed retains every prior published entry unchanged and includes 15 total release entries. Release is public at `https://github.com/yangshangwei/multica-0.4.37/releases/tag/v0.8.9`.
- Lint/TypeCheck: PASS in frozen-source main CI `46270690528`, successful `frontend-build` / `Build, type check, and lint`; knip checks also pass. Tests: frontend-test, both shared-view shards and backend-tests pass at that source; source-bound Windows `46271476253` and Release verification also pass. No unchanged-source broad suite was rerun locally for packaging review.
- Local review executed archive/blob/content hashes, source comparisons, target config checks, binary metadata/architecture checks, actual schema/ledger/log/cleanup checks, report parsing/privacy and checksum verification. The prior continuation review also covers helper syntax and negative admission/download tests.
- No shared-spec update is required: existing changelog/offline-delivery specs already cover exact feeds, actual vulnerability gates, auth/config preservation, build exceptions, scoped acceptance and publication verification.

## Remaining online gates

1. Upload only these exact reviewed payload bytes, refusing conflicting names/digests.
2. Fully download every published payload and compare actual size/SHA256, confirming the remote asset snapshot remains unchanged.
3. Generate and upload `FINAL-VERIFICATION.json` and `SHA256SUMS.txt` last. Validate the manifest covers the final receipt and every payload, excluding itself.
4. Verify final GitHub/local asset-name set, size and SHA256 equality including both receipts. Only then report end-to-end delivery complete.

## Reviewed payload snapshot

The following snapshot binds this PASS to the reviewed payload bytes. It excludes the two later online receipt files by design.

```json
[
  {
    "name": "BUILD-VERIFICATION-v0.8.9.zh-CN.md",
    "bytes": 4132,
    "sha256": "798e140145ddfe27413f15654161918047916de51951fc392dc739f6bddebab0"
  },
  {
    "name": "CONFIG-CHANGES-v0.8.9.zh-CN.md",
    "bytes": 5140,
    "sha256": "68973edb61492e298cc74b0e7b0c86c22eeba36239e7ad4b80519f56546c12e7"
  },
  {
    "name": "CONFIG-INVENTORY-v0.8.9.json",
    "bytes": 4753,
    "sha256": "ceb4c3c90998dcf69b997537eb5bff4164eb270ad2a874ace4b95919cd5b3805"
  },
  {
    "name": "README-v0.8.9.zh-CN.md",
    "bytes": 3102,
    "sha256": "4634260e595a2f0d9cc0f90a494b050a382134da38dbd025f0d8437d6898bd18"
  },
  {
    "name": "RELEASE-NOTES-v0.8.9.zh-CN.md",
    "bytes": 2465,
    "sha256": "c247c4f021f950ca0d5689df140659447b82365c45c5464c54818dcbc0230abb"
  },
  {
    "name": "SQL-AUDIT-v0.8.9.zh-CN.md",
    "bytes": 1972,
    "sha256": "efe3fe0fb156aaba9593aaaf131cd14a8a777d8dafcc29aac50c4c0a0dbe37e8"
  },
  {
    "name": "SQL-INVENTORY-v0.8.9.json",
    "bytes": 761409,
    "sha256": "6f00d885885804acf25403846ccd2fca4b7c4a2f73b70017d2d46e08193c8cde"
  },
  {
    "name": "SQL-SHA256SUMS-v0.8.9.txt",
    "bytes": 235345,
    "sha256": "7d2eb34bc1b62727f8eb83a76ea66ce5d924ac818d7ba1c2af8a504a09e8ef97"
  },
  {
    "name": "UPGRADE-v0.8.9.zh-CN.md",
    "bytes": 12563,
    "sha256": "a090dfce7fefb113a1a9eace851e834594b2893b7f3bb6e7488be294020993ec"
  },
  {
    "name": "admin-resource-publishing.zh-CN.md",
    "bytes": 4931,
    "sha256": "e0585804ca33917a30c52f0eb574159105ba8fc961dca927db7515bb338ef2bc"
  },
  {
    "name": "build-source.json",
    "bytes": 3876,
    "sha256": "32d8e8b17af8a601bda36fb32b3492139019c93c575109f19b61cf33e3a04e0c"
  },
  {
    "name": "changelog-metadata.json",
    "bytes": 546,
    "sha256": "649eaee0b2d67fb110ff4d28933cddf8aadc0912645c0e558035c5ae5c7e0e7d"
  },
  {
    "name": "changelog.json",
    "bytes": 132470,
    "sha256": "238d5fffe7d25a87f555673f79ae584cc22cd08d3e3ddde591027f743470a636"
  },
  {
    "name": "changelog.md",
    "bytes": 463,
    "sha256": "2844dcee7a80b40f5d2669f849ee772576d0f37318be8977ba29d370ec969fa4"
  },
  {
    "name": "desktop-intranet-update-runbook.zh-CN.md",
    "bytes": 38179,
    "sha256": "c4b65f75a5c54a95c69b4480f5c290614f112414a0908a52dd0839cfa89e7414"
  },
  {
    "name": "download.json",
    "bytes": 161,
    "sha256": "fc27884d655658614b689a4261848efd810a8dcd7d23265542cf156631c964c4"
  },
  {
    "name": "latest.yml",
    "bytes": 371,
    "sha256": "8c3bff3ff018906e8a53522bef85692bc15fcdea40496cff52f569579f2a7740"
  },
  {
    "name": "linux-cli-provenance.json",
    "bytes": 1843,
    "sha256": "814a9a545dfaf74492afc74c07de97cfde430552a0a44b05cea993c33d99671c"
  },
  {
    "name": "mcp-catalog-publishing.md",
    "bytes": 21404,
    "sha256": "e46ce4d4a3020d6d1f08e232d30310397ae6e303b662db45801b940476e1e52d"
  },
  {
    "name": "mcp-intranet-setup.md",
    "bytes": 6133,
    "sha256": "a9e0cc0a012faff20db045febce3d3383dcaf3aee9a29206f3657dac7f65929a"
  },
  {
    "name": "multica-cli-0.8.9-linux-amd64.tar.gz",
    "bytes": 9255254,
    "sha256": "3461ecf9817c4d5b1afcda12fc09f462db0102c76e870f5ed749e9c5095f0996"
  },
  {
    "name": "multica-cli-0.8.9-linux-amd64.tar.gz.sha256",
    "bytes": 103,
    "sha256": "1e0e413b77b8f67378613c560c5ed188aea5ed18669b5c01aedd755a9c7fcf25"
  },
  {
    "name": "multica-cli-0.8.9-windows-amd64.zip",
    "bytes": 17918409,
    "sha256": "74ef986400143ab86db5f20c9066ae08d8ae33b31151609575c095948c6419c8"
  },
  {
    "name": "multica-cli-0.8.9-windows-amd64.zip.sha256",
    "bytes": 102,
    "sha256": "844c1ccf5c336b448d3f58e446fd30876e37a63d1ebe4e8de6583915272b649d"
  },
  {
    "name": "multica-desktop-0.8.9-windows-x64.exe",
    "bytes": 181995607,
    "sha256": "595a0987dfa183bde4384524402fdecfbd40d6e402c3ef2ea20abe8267cf27ee"
  },
  {
    "name": "multica-desktop-0.8.9-windows-x64.exe.blockmap",
    "bytes": 191811,
    "sha256": "c38412249974593725a098d7a776159e1f5ce23231f2eeb95f93fc9bc7a8deaa"
  },
  {
    "name": "multica-desktop-0.8.9-windows-x64.exe.sha256",
    "bytes": 104,
    "sha256": "159f6b15c20e2ea267b82c254404d3ca149df133b59afa5ef851b55b5e3f88e8"
  },
  {
    "name": "multica-server-upgrade-v0.8.9-linux-amd64.tar.gz",
    "bytes": 308029219,
    "sha256": "b96ab594bb907364a4dc3ccbb02092226d9f728de03b27aede2ef54824e004df"
  },
  {
    "name": "multica-server-upgrade-v0.8.9-linux-amd64.tar.gz.sha256",
    "bytes": 115,
    "sha256": "eaa0b3160716af937ce6a0d3fcad30aa7283c8ebd99995513c7772474912f3f6"
  },
  {
    "name": "offline-upgrade.zh-CN.md",
    "bytes": 52906,
    "sha256": "47de6290715cb1dd601f665f72f72b484c0ae41177480232e9ade331f6bcdb7b"
  },
  {
    "name": "release-ci-verification.json",
    "bytes": 2932,
    "sha256": "dcedd86adb3205474e4d351b397caadad3d4d158055c270a9be9daa6d2dd166f"
  },
  {
    "name": "saved-images-verification.json",
    "bytes": 1412,
    "sha256": "08f06604cdd46977e1c0907548269ba3d7a9564db3195e261b1faf5c6ab21acc"
  },
  {
    "name": "server-build-verification.json",
    "bytes": 2871,
    "sha256": "1015b26b0d868a57a553dcae521da861c31b1fc0109afc520eff3e63ee8ba1d8"
  },
  {
    "name": "server-package-verification.json",
    "bytes": 4491,
    "sha256": "9c4fb6963207afe86c81aa8593603d8dcca36b15ba3e490b011bd514455ca0c0"
  },
  {
    "name": "server-toolchain-verification.json",
    "bytes": 22235,
    "sha256": "a81521f0a5185f5531296b4ab67521f995a9244935b90342b65f637398485f47"
  },
  {
    "name": "server-verification.json",
    "bytes": 7704,
    "sha256": "c3f108cb265ae1bb7ffcca91d319777aee837a0f79be74a1da4c64b886fa26a4"
  },
  {
    "name": "upgrade-delta.json",
    "bytes": 589,
    "sha256": "ebea978590f79515378955699fbacdbe574314ecba9e3c439daf108447850100"
  },
  {
    "name": "windows-cli-provenance.json",
    "bytes": 651,
    "sha256": "f194b5332e68ce2346e029504f5426bf6dbaeb3b0038c90b1b045d795065b924"
  },
  {
    "name": "windows-verification.json",
    "bytes": 3314,
    "sha256": "42ecc5cc34a31a5b772dd7e17271d628cdf18848bcd2a23e39744b390dbfb293"
  }
]
```


## Continuation reconfirmation (2026-11-30 Asia/Shanghai)

A second continuation reviewer independently reconfirmed **PASS; no blockers, fixes or public-payload changes**. The existing 39-file snapshot still matches every current payload size and SHA256. This append preserves the original review and leaves upload/full-download/final-receipt verification with the main session.

- Rehashed the actual outer archive and all 24 files; compared the acceptance directory, fixed-source runtime files, both guide copies, version supplement and exact CI feed. Rehashed all 47 saved-image blobs, checked three current target-platform loaded rootfs/runtime configs and absence of runtime `NODE_OPTIONS`. Read backend archive layers directly: all five actual ELF hashes match the audited binaries, and all 1,754 migration SQL files match frozen Git. Re-ran Go metadata inspection; all five compilers are `go1.26.11`.
- Rechecked public/raw evidence hash bindings, all 108 SQL observation hashes, both unchanged 877-row ledgers including original timestamps, before/after sentinels, retained templates/overlays and backed-up configuration, restored-database results, actual restart records and all three schema snapshots. Raw fault state is exited/1, failed/recovered ledgers match, omitted-old-migration health is 503 with 876 rows. Current read-only Docker label queries confirm owned containers, networks and volumes remain absent.
- Revalidated native Windows report and screenshot hashes, exact accepted updater payloads, installed Desktop/CLI PE `0x8664`, standalone CLI ZIP CRC/binary identity, EXE SHA512/YAML/download JSON correspondence and 20 actual stress run/pass events. Existing unsigned/business-retention/automatic-update/provider/customer-host limitations remain accurate.
- Independently recomputed 3,834 immutable Git blob size/SHA256 comparisons across the two commits and all 1,900 SQL checksum entries. Exactly the two reported application queries differ. Scanned all 34 public text payloads against 26 actual private-fixture secret values and token/JWT/private-key patterns: no credential disclosure found.
- Fresh GitHub API reads confirm main, native Windows and Release runs completed successfully at the frozen commit. Main `frontend-build` / `Build, type check, and lint` is successful; both view shards, frontend tests, backend tests, native jobs and Go vulnerability scan are successful. These are unchanged-source CI results; no broad local product suite or acceptance runtime was rerun.

Review-command note: a raw-state assertion initially expected an unrecorded `Running` field. Inspection showed the intentionally retained state uses `Status`; the corrected read-only assertion verified `Status=exited` and `ExitCode=1`. No artifact or product change was needed.
