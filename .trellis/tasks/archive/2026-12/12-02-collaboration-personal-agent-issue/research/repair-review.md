# Repair quality review

## Scope and independence

Read-only review of the current repair diff and acceptance records on 2026-12-03. Reviewed other lanes' collaboration E2E changes, knowledge fixture updates, check-environment propagation, reverse-lookup API/service/schema/tests and current skip reconciliation. No test/build processes were started during the coordinated main-session verification window.

This reviewer authored `scripts/dev-env*`, workflow/settings E2E repairs and the supplemental Go fixes. Their previously run checks are evidence, but this review does **not** claim independent approval of those authored changes. The main session remains responsible for final integration and full `make check`.

## Findings

1. **Low severity: baseline failure line pointers are offset.** The retained `make-check-r3.log` SHA256 matches the baseline record. F01–F09 identities are correct, but raw LF-delimited header lines are respectively **10041, 10100, 10153, 10220, 10264, 10281, 10298, 10337, 10382**, while `browser-baseline-inventory.json` records nearby blank/error lines. Correct the pointers during final consolidation; do not rewrite the raw log. Reported to the parent, baseline not edited concurrently.
2. **Evidence wording corrected in this review.** My prior supplemental backend report described selected MCP template tests as HTTP lifecycle coverage, but those selected builtin/development tests use stdio. Public HTTP recipe inapplicability remains justified by the empty public HTTP catalog and retained conditional guard. Actual HTTP deployment lifecycle coverage is `TestMcpMarketDeploymentLifecycleAndLegacySummaries`; cite its current final handler-package result separately. Corrected my own report and resolution-generator description without changing tests or applicability.

No actionable production-code defect was found in the independently reviewed repair changes. This is not a final all-green verdict; the current browser resolution still contains failed and unexecuted supplemental cases.

## Contract and assertion review

- **Reverse lookup privacy:** `ReadWorkIssueCollaboration` requires an authenticated human principal. Its repeatable-read transaction validates current target membership and issue existence before an absent actor-specific mapping returns null. Existing mappings still require current source handler authority and available target. Missing target, nonmember and machine cases retain hidden-resource errors; other target members cannot distinguish a foreign mapping from no mapping. Handler retains `Cache-Control: no-store`. HTTP/service tests assert both authorized-empty and unauthorized404 paths.
- **Core null handling:** `PersonalWorkSourceSchema.nullable()` validates a legitimate JSON null rather than treating it as malformed. The populated `PersonalWorkSource` exported type now uses `NonNullable`; this resolves the earlier dereference integration finding while `parsePersonalWorkSource` still returns object-or-null. Malformed non-null references remain schema-rejected; the populated Views component still renders only after the existing query guard. Final typecheck is the execution proof.
- **Mention fixtures:** exact accessible label tracks the human-only contract (`Issue participants`). Permission refusals, newly added mention recipients, persistence, account navigation and zero shared-execution assertions remain.
- **Native parent menu:** supported ArrowRight opening now asserts submenu expansion before the original remove/set-parent actions. Persistent parent IDs and navigation/history risks remain covered. The evidence explicitly avoids claiming OS hover coverage; original failed-hover and intervening focus-failure evidence remain available.
- **Information handoff/recovery:** updated labels match current submit-information/request controls. Recipient confirmation additionally checks exact Account ID, avoiding same-name ambiguity. Request IDs, role observations, chosen recipient/status and retained receipt assertions stay in place. The detail journey uses the ordinary request's current question field and server default; managed metadata checks remain in their owning recovery fixtures.
- **Knowledge acceptance:** positive creation now asserts v1 human contract and `legacy_knowledge_excluded=false`; historical manual input still asserts exclusiontrue. Automatic adoption, source proof, actual controlled daemon input, no-project/manual negatives and stale proof denial remain. Self-completion uses current single-note contract and adds persisted result/accepted-decision checks.
- **Check environment:** the copied task env appends `TASK_DATABASE_NAME` from the allocated API database beside `DATABASE_URL`/`POSTGRES_DB`; the test verifies both effective binding and unchanged source env. No guard is removed to admit a mismatched database.
- **Default registry selection (self-authored, not independent approval):** explicit names select only their recorded checkout; no-name operations reject ambiguity instead of taking an older first match. Existing unique selection, named cross-checkout read operations and process-ownership checks remain. Separate regression evidence covers actual selector execution without real services.
- The reviewed E2E diff adds no skips, retries, timeout extensions, catch-and-ignore paths or deleted business cases.

## Counting and evidence review

`browser-repair-resolution.json` is authoritative for current execution; the baseline file retains immutable499-case identity (366 pass,9 fail,124 skip) and may contain partial rerun annotations from individual lanes. The resolution uses actual report results and retains failed attempts; a later skipped result does not overwrite an executed result. The133 original failed/skipped file-title identities are unique, and an audit found no suffix-title collisions among current reports. All referenced log/report files inspected exist. Do not sum directed and complete runs as distinct tests.

The104 non-Agent skip ledger has104 unique package/test identities; current resolution is101 actual passes,1 retired shared-launch contract,1 public-HTTP-catalog inapplicability and1 Windows platform blocker. Additional historical Agent evidence is explicitly outside that104 denominator:3 Linux conditions actually passed,1 Windows Unicode-shell condition remains unexecuted. Test/subtest event counts remain distinct from top-level test counts.

Shared-launch retirement is supported by the current human-delivery spec and executed production-router refusal, daemon non-dispatch/capacity and CLI no-human-credential-fallback tests. These protect the replacement contract; they do not claim the retired three-dispatch flow ran. Windows drive-root and cmd.exe tests require Windows and cannot be marked passed from Linux/macOS runs.

Before completion, regenerate current browser and backend ledgers from final evidence, attach the final full-gate result, retain real platform blockers, and correct baseline line pointers. No task archival or full-green conclusion is justified while applicable tests remain failed or unexecuted.

## Handoff update: final gate failure supersedes provisional review

At2026-12-03 10:50 Asia/Shanghai, parent `repair/make-check-final-r1.log` exited1 naturally at stage3: `scripts/dev-env.test.sh` reports `FAIL: a new explicit name reused an existing allocation`. This reviewer authored that fixture, so the failure is an unresolved owning-lane integration issue, not independently cleared by this report. Static15/15 and TypeScript14462 tests passed; final Go/build/browser stages did not run. Reproduce using the final gate's inherited private environment, compare the probe's actual allocation and environment precedence, and retain distinct red/green logs. No further repair was made after the user's new-chat handoff instruction. Detailed continuation and wrapper caveats are in `repair-backend.md`.
