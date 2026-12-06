# Handler claim fixture diagnosis

## Scope
Original checkout handler tests only. Production claim logic,150-second freshness fence, stale/offline negative coverage and active clean-worktree full run are unchanged. Fresh diagnostic DB was explicitly allocated by parent and is verified before test execution. Private logs: /private/tmp/multica-release-091-handler-fixture/.

## Original evidence
Full clean-worktree handler race package began23:50:24+08:00. `TestDeleteBuilderSessionLocksAgentBeforeTasks` (which refreshes the shared runtime) ran23:59:54. The five failures ran00:09:33–00:09:51: PendingQueueHeadMatchesClaimForEqualCreatedAt; ClaimTaskByRuntime_ChatProjectContext; ClaimTask_IssueProjectInForeignWorkspace_DegradesToWorkspaceRepos; ClaimTask_ProjectResourceFromForeignWorkspace_IsFilteredOut; ClaimTask_AutopilotRunOnlyForeignWorkspace_CancelsTask. They all use the TestMain runtime and omit a fresh heartbeat before claim. The adjacent quick-create tenant test creates a fresh runtime and passed.

## Ranked hypotheses and test
1. Expired shared heartbeat: changing only last_seen_at back to now should restore existing claim/tenant assertions.
2. Shared agent capacity residue: claim stays empty despite heartbeat-only correction.
3. Authorization or feature-gate drift: claim rejection persists after heartbeat-only correction.

A regression fixture expires only the shared runtime to ten minutes old before each existing complete test function, preserving its original assertions and cleanup. It restores the prior heartbeat at cleanup and never modifies runtime status. Run through the normal CLI guard with Go1.26.11,-race,-p1,-parallel1 and generated private JWT. The red run reproduced all five exact original failures in0.37s of test execution. After heartbeat-only setup fixes, the five expiry subtests and six original top-level cases passed under the race detector:12 pass events (7 top-level plus5 subtests),0 failures,0 skips. TestMain kept the database boundary and generated JWT; no real agent CLI ran.


## Change boundary and results

Only these intended-positive claim sites renew their actual selected runtime's
`last_seen_at` immediately before claiming: `chat_pending_tasks_test.go`,
`chat_project_context_test.go`, and the three affected cases in
`claim_project_context_test.go`. No runtime status is changed; no global heartbeat
loop or automatic refresh was added to `handlerTestRuntimeID` or agent helpers.
`claim_payload_fixture_test.go` locks the package-age case by invoking the same
original assertions after heartbeat expiry and restores its previous timestamp.

The fresh reproduction rejects the capacity/auth/gate alternatives: all tests
changed from their exact no-task symptoms to their original expected task/payload
or intentional500 isolation error after only the fixture heartbeat was renewed.
The production stale/offline release matrix remains canonical in
`service/runtime_health_gate_test.go`; its source was not modified.

Executed command via the normal agent CLI guard, private HOME/TMP, explicit
Go caches and parent-issued database permit:

```
go test -race -count=1 -p 1 -parallel 1 -timeout=10m -json ./internal/handler \
  -run '^Test(ClaimPayloadFixturesRenewExpiredHeartbeat|PendingQueueHeadMatchesClaimForEqualCreatedAt|ClaimTaskByRuntime_ChatProjectContext|ClaimTask_IssueProjectInForeignWorkspace_DegradesToWorkspaceRepos|ClaimTask_ProjectResourceFromForeignWorkspace_IsFilteredOut|ClaimTask_AutopilotRunOnlyForeignWorkspace_CancelsTask|ClaimTask_QuickCreateProjectInForeignWorkspace_DegradesToWorkspaceRepos)$'
```

Red/green per-test evidence and source fingerprints are in
`handler-fixture-red-green.json`; credential-free summary only is suitable for
sharing. Raw logs remain private. Formatting and scoped diff checks passed.
Scoped `go vet -p 1 ./internal/handler` passed (Go1.26.11). Coordinator must replay the full
handler package on a new database; the targeted result does not relabel the
original full run as passed. No commit/push or active clean-worktree edits.
