# Legacy supplemental acceptance — 2026-12-02/03

All **33 assigned original skips actually ran and passed**. No assigned case is
retired, inapplicable, skipped or unexecuted. `repair-legacy-supplement.json`
preserves each original ID, file, title, skip guard and an exact passing JSON
report/result with zero retries. Original failed runs remain unchanged.

## Environments

The task-owned legacy allocation uses API 18574, production Web 13494 and built
Electron renderer 5668. Private configs and process ledger live under
`/Users/artisan/.multica/personal-work-20261202/repair/`. `legacy-extra.json`
enables native/mention/CLI gates; `legacy-resources.json` additionally mounts the
owned MCP directory, live changelog feed and artifact roots. Actual API health,
listener PID, source revision and renderer/Web fingerprints are recorded in the
private detail provenance. No service was adopted solely from HTTP reachability.

The source revision is `2665904ba4816c7f48392dbf29c797d016ea4a6f` plus current
uncommitted work. `api-r2` contains the reverse-read correction below. Last API
PID was 84569 under `legacy-resources`. After this lane completed, the parent
requested cleanup: API 84569, Web launcher 56599 with listener child 56754, and
renderer 56600 were matched against recorded commands/process groups/ancestry
before stopping. All three listeners are absent; `legacy-cleanup.json` retains
the proof. Databases and configuration are retained.
The M1 test owns a separate loopback relay on 57575: it must not bind the existing
renderer listener. Its real Web and Electron builds remain the shared production
artifacts; the relay only serves them and forwards actual API/WS requests.

Description assistance and recommendations used separate repository deterministic
provider scripts on owned ports 57940 and 57941. Their API configuration points
only to loopback. Both provider processes were stopped after exact command/PID
verification. No external model or installed Agent account was used.

The explicit built CLI is copied byte-for-byte to
`server/bin/personal-work-repair-multica`, satisfying existing checkout path
guards; SHA-256 is
`90f084684096f42050ee0040d0d86b283c9780468014e3d22cc71cb899cbcb54`.
No guard was removed. M1 uses fresh synthetic ordinary issues, real artifact
approval/packaging APIs, verified digests and `providerCalls=0`.

## Original skipped groups and final evidence

All report paths below are relative to the private repair directory above.
The complete report may include additional previously passing tests; the counts
in the second column are only the assigned original skips.

| Group | Original cases passed | Passing report |
| --- | ---: | --- |
| Legacy native | 6 | `legacy-native-cli-mentions.json` (all six native cases passed; unrelated failures retained) |
| Mention discovery | 3 | `legacy-mentions-fixed.json` (3/3) |
| Compiled CLI | 6 | `legacy-cli-fixed.json` (6/6) |
| AI description assistance | 8 | `legacy-assist.json` (8/8) |
| Actor recommendation | 4 | `legacy-recommend.json` (complete related files 22/22) |
| Live changelog publication | 1 | `legacy-resources-before.json` (both changelog cases passed) |
| Deployment MCP catalog | 1 | `legacy-resources-before.json` (complete MCP file 5/5) |
| Human detail journey | 2 | `detail-repaired-r2.json` (2/2; Web 32.7 s, actual Electron 40.1 s) |
| Evidence completion M1 | 2 | `m1-completion-fixed.json` (2/2; Web 3.7 s, actual Electron 4.8 s) |

The two original notification failures also passed again under the verified
allocation: `notifications-fixed.json`, 2/2, 17.8 s. The exact database-name guard
was kept. Parent owns its check launcher configuration-source fix.

## New failures found and repaired

1. **Ordinary issue reverse association lookup emitted expected 404 errors.**
   All three newly enabled mention journeys completed their interaction/draft
   assertions but failed strict zero-error diagnostics on repeated
   `/api/issues/{id}/my-collaboration` 404s. The product service now checks current
   ordinary issue existence and workspace membership in the same read snapshot,
   then returns HTTP 200 JSON `null` when the viewer has no private mapping.
   Another target member receives the same empty result, so mapping existence is
   private. Nonmembers, missing ordinary issues, machine callers and lost source
   authority keep refusals. Core accepts null as a valid response; malformed
   references still fail schema validation. No E2E diagnostics were suppressed.
2. **CLI binary location.** Initial six CLI attempts correctly refused a binary
   outside `server/bin`. Copying the owned build into the accepted directory made
   the complete six cases pass without editing their guards or assertions.
3. **Human information form drift.** Detail fixture still selected a hidden status
   and used old note/Confirm labels. It now verifies the ordinary default status
   is implicit and uses Information needed, Send information request and Submit
   information. Exact outgoing default status, observations, recipient and saved
   request IDs are still asserted.
4. **Native capture composition.** The new personal-work entry made the entire
   expanded header 736 px tall, beyond the native content viewport's 724 px
   capture budget. The same content is now captured as title/responsibility and
   actions/participants, each retaining all original geometry/containment checks.
5. **Electron navigation response retirement.** CDP sometimes no longer exposes
   the body of a completed reload request. Detail refresh still fences the new
   navigation's real 200 response, then reads through the authenticated renderer
   for Electron. It uses the renderer's actual token/cookies, validates the schema
   and exact issue ID, and waits for the visible matching title. There is no catch,
   retry, mock or swallowed failure.
6. **M1 environment setup.** An API without artifact roots returned 503 as designed;
   restarting the owned API with actual staging/output configuration enabled real
   local packaging. The native relay initially collided with occupied renderer
   port 5668; assigning dedicated relay 57575 and its explicit allowed origin
   resolved it. No existing listener was stopped for the relay.

## Owning-layer verification

- Red regressions: HTTP absent reverse mapping expected 200 but got 404;
  Core null schema expected valid but failed. Logs `reverse-go-red.log` and
  `reverse-core-red.log`.
- Green: all 11 named PersonalWork handler/service tests pass with `-race` on the
  separate migrated `multica_personal_work_repair_reverse_20261202` database;
  `reverse-go-green-r2.log`. The first non-red command was invoked from the wrong
  directory and remains separately recorded in `reverse-go-green.log`.
- Core API and collaboration suites: 24 tests across 2 files pass;
  `reverse-core-green.log`.
- Core and Views typechecks pass; focused Core eslint and `git diff --check` pass.
- Product correction confirmed by all 3 original mention journeys with zero
  captured writes, console/page errors or failed HTTP requests.

## Changed files and remaining scope

Product files: `server/internal/service/collaboration_work_issue.go` and owning
service/handler tests; `packages/core/collaboration/personal-work-schema.ts` and
`packages/core/api/personal-work.test.ts`. Existing handler JSON serialization
correctly emits a typed nil as `null`; no handler implementation change needed.

Fixture files: `e2e/fixtures/collaboration-detail-journey.ts` and
`e2e/collaboration-detail-journey.spec.ts`. The personal-work API contract and
server spec document empty reverse reads. No dependencies were added, no tests
were deleted/skipped, and no retries or timeouts were increased.

This lane is complete. Parent still owns final `make check`, combined all-124
reconciliation and any other lanes' failures. Native OS hover/focus limitations
and earlier failed attempts remain in `repair-collaboration.md`; this document
does not turn failed historical runs into passing ones.
