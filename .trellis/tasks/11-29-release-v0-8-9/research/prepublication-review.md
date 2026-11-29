# v0.8.9 prepublication review

Scope: independent static review of the four new Chinese delivery documents and prepared server acceptance harness. This is not final artifact acceptance and does not authorize skipping pending release gates. Frozen source: `b22bec26b71a1977d942313298c8b169cd622f6c`; actual old package: v0.8.8 / `d2c9240eaf9f768446faba93cac625bd63e9cf53`.

## Result

No blocking defects found in this scope. No files were fixed or changed except this review record. No production code, frozen source, binaries or acceptance runtime was modified or executed by this reviewer.

## Checked

- The version supplement distinguishes v0.8.8→v0.8.9 from historical generic v0.6.7→v0.8.8 instructions. It accurately records no environment/deployment-script/migration/download-service code changes, while identifying compiled query changes and the saved security-squad instruction/skill updates.
- Service instructions preserve authentication, secrets, deployment identity, original Compose project and ordered overlays. Commands retain PostgreSQL for backup, stop writers, use real supported upgrade options, check `/healthz`, avoid volume deletion and keep rollback limitations explicit. Existing project-name preservation is required in the prose; operators must carry their actual project environment rather than use a new project.
- Download-center commands match actual collect/publish/verify argument parsing. Binary and blockmap precede YAML and JSON; configuration and historical assets are preserved. Manual offline publishing points to the existing runbook.
- Windows evidence wording does not claim business-state retention, automatic updater, signing/SmartScreen or differential updates from the selected business=false lifecycle. Reports are references to future/final evidence, not premature success assertions.
- Harness baseline paths, archive hash, commit, version labels and expected 877-entry unchanged ledger target actual v0.8.8. Remaining `088` names describe retained synthetic baseline data, not stale cleanup targets.
- Harness owns unique `multica-release-089-final-*` projects, `multica_release_089_final_*` databases and ports 28981–28985 / 23981–23983. Destructive cleanup runs only against those projects, inspects project labels and verifies removal. Temporary-container cleanup checks its dedicated owner label. Baseline setup refuses pre-existing deployment directories and Docker projects.
- Formal input binding checks archive SHA256, source commit, exact CI feed/metadata digests, frozen migration bytes, both source guide copies and later feed/API correspondence. Public summarizer requires all runtime/fault/cleanup receipts and emits allowlisted fields with credential checks. Final artifact bytes and runtime results are still the delivery lanes' responsibility.

## Verification

- Syntax: all 6 Bash blocks in the four new documents passed `bash -n`; all 9 top-level Python harness scripts passed AST parsing without execution.
- Lint: PASS in current-source CI run 46270690528, frontend-build step `Build, type check, and lint`, inspected directly through GitHub on 2026-11-29.
- TypeCheck: PASS in the same current-source step. Dead-code/phantom-dependency (knip) and generated documentation/export checks also passed.
- Tests: current-source frontend-test (`Test web, core, and desktop`) passed; parent separately owns remaining backend CI, native Windows reports, formal Docker run, artifact and remote SHA verification. No duplicate broad tests were launched for documentation-only review.

## Pending gates, not defects

Do not mark the release complete until frozen main backend CI, new tag Release verify/manifests/publication, formal package acceptance, downloaded native Windows provenance, download HTTP verification, final checksum manifest and remote-asset equality have completed. Runtime pass claims must come from the final reports. The `UPGRADE` bytes must match the final sealed archive after any subsequent edit. No further spec changes are necessary for this packaging-only pass; its constraints already appear in the existing offline-delivery/changelog specs.

## Reviewed document digests

```json
{
  "UPGRADE-v0.8.9.zh-CN.md": "a090dfce7fefb113a1a9eace851e834594b2893b7f3bb6e7488be294020993ec",
  "README-v0.8.9.zh-CN.md": "4634260e595a2f0d9cc0f90a494b050a382134da38dbd025f0d8437d6898bd18",
  "RELEASE-NOTES-v0.8.9.zh-CN.md": "c247c4f021f950ca0d5689df140659447b82365c45c5464c54818dcbc0230abb",
  "CONFIG-CHANGES-v0.8.9.zh-CN.md": "2b612addd348200003b2f11e09c680fbc8976b01ebdf5aa322637b3d054b89bb"
}
```

## Windows final-lane review

Independent review completed 2026-11-29 against the actual public bytes and private native/download receipts. **PASS; no blocking findings or edits.**

- Live GitHub run 46271476253 reports completed/success at the exact frozen commit. Native lifecycle records actual v0.8.8 installer SHA256 `b41f87075bdfb6f210e89319d30f398f5aeae88c2e1106708567c43260754d1d`; independently hashed the retained old EXE and matched it.
- Independently hashed the four public update files. EXE SHA256 is `595a0987dfa183bde4384524402fdecfbd40d6e402c3ef2ea20abe8267cf27ee`, 181995607 bytes. Public EXE/blockmap/latest.yml equal the downloaded accepted candidate files, and all four equal the HTTP publication receipt and public windows-verification.json.
- Recomputed whole EXE SHA512 and checked both latest.yml digest fields, path, version and size; download.json projects the same version/file/size. EXE .sha256 matches actual bytes.
- Raw lifecycle has passed install_previous/upgrade_candidate/uninstall/reinstall_candidate/final_uninstall. Both collaboration native reports match the frozen commit and actual extracted Desktop/CLI/ASAR hashes. Independently inspected PE headers of the installed Desktop and bundled CLI: both `0x8664`; installer-loader architecture is not used as proof. Native screenshots and report hashes match.
- Native transport report confirms 16 checks. Raw stress JSONL contains exactly 20 run and 20 pass events for concurrent identity persistence. Public counts match.
- All five public evidence digests match underlying native-binding, payload-verification, HTTP, browser and source-comparison records. Initial and restarted HTTP reports show HEAD 200, Range 206, full EXE checksum, no-cache metadata, preserved administrator configuration and old assets. Browser report records no attempted external requests or page errors, and successful cleanup. Per-block blockmap checksums and actual updater remain explicitly untested.
- Public report correctly marks unsigned build, no business-state-retention proof, no automatic update proof, knowledge-OFF-only scope and customer-host limitations. Scanned current public text/JSON for token/JWT/private-key shapes; none found. No raw account/credential evidence was copied into the reviewed public report.

### Build-only recipe exception

Parent authorized the existing offline-delivery spec's build-RUN heap adjustment after local emulated V8 OOM. Independently compared Dockerfile.web against its frozen Git blob: the sole difference is `RUN NODE_OPTIONS=--max-old-space-size=4096 pnpm --filter @multica/web build` replacing the original build RUN. Original SHA256 `7a6e19d8142dd24839453f8d611ded972c97c59fbaa03ae6c304e0318a7df7a4`; adjusted SHA256 `f3217ec501c2f9d02ca82b869a323a066d2bdc1e1cbf2d2c69e3a8e0824efd41`, both match build-recipe-exception.json. No runtime ENV instruction was added. Final saved-image `NODE_OPTIONS` absence remains pending; verify-images.py now asserts that absence. Final build report must disclose this recipe exception instead of claiming the recipe was byte-identical. This does not change the frozen product source or Windows binary provenance.

Reviewer commands only read artifacts, computed digests and inspected GitHub; no native workflow or server harness was rerun. An initial inspection used a wrong assumed bundled-CLI extraction path, then read the actual inventory and successfully checked `resources/app.asar.unpacked/resources/bin/multica.exe`; no artifact changed.
