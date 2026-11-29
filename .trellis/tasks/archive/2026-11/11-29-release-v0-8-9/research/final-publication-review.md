# v0.8.9 final publication review

Result: **PASS — all approved publication and actual-download verification gates complete; no blocking findings or fixes.**

Reviewed at 2026-11-29T16:57:13.835830+00:00. Source/tag commit remains `b22bec26b71a1977d942313298c8b169cd622f6c`. Public release: `https://github.com/yangshangwei/multica-0.4.37/releases/tag/v0.8.9`.

## Findings and completed checks

- Fresh read-only GitHub API inspection confirms v0.8.9 is published, non-draft and non-prerelease. Peeled the current annotated remote tag through its tag object to the exact frozen commit; the Release target matches it.
- Independently rehashed every local delivery file and every actual downloaded file. The complete sets of local payloads, downloaded files and current remote assets are identical: **41 names**. Each remote asset is uploaded, and its current ID, byte length and GitHub SHA256 digest match both download-verification records, current downloaded bytes and local bytes. No unexpected or missing asset exists.
- All original **39 reviewed payloads** retain their exact sizes and SHA256 values from `final-artifact-review.md`. Publication records show **36 new uploads plus 3 already-identical changelog assets**, with no conflicting overwrite. All publication record file hashes/sizes match actual final bytes.
- The 39 assembled payload downloads are hardlinks to the retained actual per-file download-cache results. Both final receipts are hardlinks to their separately downloaded receipt files. Every download has a different inode from the corresponding local original, avoiding a circular check of hardlinks to the original delivery files.
- All 39 payload records require actual full-download/SHA256 success and match current asset IDs. Both receipt records separately require actual full-download success. The final private receipt records 41 downloads and exact remote/local agreement; these facts were independently recalculated here, rather than inferred solely from pass flags.
- Re-ran `shasum -a 256 -c SHA256SUMS.txt` from `.artifacts/release-v0.8.9/all-downloaded-assets`: **40/40 OK**, exit 0. Its exact coverage is every payload plus `FINAL-VERIFICATION.json`, excluding the checksum manifest itself. The downloaded manifest's own bytes separately match the final remote SHA256 and local manifest.
- The public final verification receipt is byte-identical to the actual completed 39-payload full-download report. It accurately states that the two receipts follow payload transfers and require later validation; it does not fabricate self-verification. Actual timestamps and remote asset creation order confirm payload upload → payload downloads → receipt upload → final 41-download validation. Both receipts were uploaded last, and their later actual downloads plus final remote inspection now close that last gate.
- The final receipt carries the same Windows/server limitations as the previously reviewed runtime reports. No unsigned-build, automatic-update, business-retention, provider, Namespace or customer-host coverage has been added. Both new receipt files passed token/JWT/private-key pattern inspection; the original 39 public payloads remain unchanged from the prior privacy review.

Current remote `(name, asset ID, size, digest, state)` snapshot SHA256, canonicalized with sorted JSON keys: `d39b421bab33165983ec4fd331bbbe825d3aaa5053197d6f5d41748d74e6b626`.

## Verification scope and remaining risks

No runtime, tag, workflow, source, public file or remote asset was modified by this reviewer, and no transfer was repeated. Only this task-local review record was written. No new lint/typecheck/product test run was needed: unchanged-source exact-commit CI and scoped runtime acceptance were independently confirmed in the artifact review. Main owns task metadata, archiving and the user handoff.

The approved release scope is complete. Known limits remain: Windows is unsigned; installed automatic/differential update and pre-upgrade user business-state retention were not proved; knowledge ON, Namespace, paid providers, physical Linux/customer intranet hardware and offline certificate trust were not tested. These are explicit delivery limitations, not incomplete publication checks. A future remote mutation would require repeating asset equality checks against that new state.

## Final receipt digests

- `FINAL-VERIFICATION.json`: `f87ba592cf691a8a26f9a7f5a8e2e7af77e41dbf06031efcb60602a60d3a1be6`
- `SHA256SUMS.txt`: `8284feac82f32036b5b264fff99d98dc1ca410ac3ec76e5cf7d28b7a4aaa8dd8`

## Retained online evidence digests

```json
{
  "publication-payloads-executed.json": "a46f2070a475e4bbac408dea21b072d720acccf1dfccb33564eb315ce2b4fa68",
  "publication-receipts-executed.json": "24c6ea3e2639296d215a19abcfdc3f5cc8df1c6927ccf52f9657cb7f235d6bd1",
  "full-download-verification.json": "f87ba592cf691a8a26f9a7f5a8e2e7af77e41dbf06031efcb60602a60d3a1be6",
  "final-download-verification.json": "e43e9864d6e22cd28f57f6efd2d78de895f11b3f8a1cfdbd9a15a137c18dc306",
  "remote-verification.json": "e0a020b95bd495d428f91a207cdc0bd15deaed21d968a2b12ab2e244ac76448a",
  "downloaded-manifest-check.log": "4a5d2b8a139259287686b0eabc899444283f886f1f28483bad35295ec46fe4c8"
}
```
