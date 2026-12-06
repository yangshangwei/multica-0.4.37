# Expiry fixture diagnosis and minimal repair

Worktree: `/Users/artisan/.codex/worktrees/release-091-service-fix/multica-0.4.37`, base90a6980ca1. Only `server/internal/service/collaboration_knowledge_view_test.go` changed (9 insertions,1 replacement). Patch: `dist/expiry-fixture.patch`. Handler source remained byte-identical.

## Change boundary
The knowledge history case used host time to construct an expiry whose database constraint and approval enforce PostgreSQL time, then waited on host time only. Derive the unchanged two-second expiry from the existing `knowledgeDBNow`; explicitly prove a readable, approvable candidate before expiry; wait past both PostgreSQL and host expiry before the existing history/rejection assertions. No production SQL/clock/expiry rule, immutable row, case deadline or TTL changed.

The handler's real terminal INSERT hook already uses database time. Keep that test unchanged. Low-contention replay reached its positive preparation and actual terminal insert with the original two-second boundary; no longer TTL was needed.

## Verification
- Fresh parent-permitted database identity was checked before test execution; no database lifecycle actions were performed by this lane.
- Go1.26.11 with race detector, CLI sentinel guard, private HOME/TMP, explicit caches and sanitized environment.
- Unchanged handler test repeated3times serially:6boundary subcases plus3parent events passed,0failed,0skipped; exit0.
- Repaired service test with temporary phase-only logging repeated3times serially:3passed,0failed,0skipped; expiry stayed2seconds. Logs show database/host clock, proposal return, stored proposed_at/expiry, successful initial read and both clocks beyond expiry.
- All diagnostic logging removed; exact final service source tested once:1passed,0failed,0skipped, exit0.
- gofmt and git diff --check pass. No handler or production source changes.

## Evidence limits
The low-contention timing observations do not reconstruct clock skew or admission duration in the earlier full failure. The original handler/service failures remain valid failed runs. This targeted evidence supports the corrected fixture contract and environment, but does not replace fresh complete service and handler package replay.

Sanitized phase evidence and result counts: `dist/expiry-fixture-report.json`. Private raw logs: /private/tmp/multica-release-091-expiry-diagnostic-20261206T170120Z (do not publish wholesale).
