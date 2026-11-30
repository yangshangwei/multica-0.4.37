# Shared collaboration runtime retirement implementation

Owner: runtime_retirement native implementer. Last updated: 2026-12-01 (Asia/Shanghai).

## Result and boundaries

- Resource registration/reconfiguration/offer/adoption/consent/revocation, command/cancel, stop/resume and AI-policy producer bodies removed. Authorized historical compatibility calls return `410 collaboration_ai_removed`; current human object authorization remains before disclosure.
- Runtime discovery returns an empty run list. Claim/Permit/capability registration refuse permanently after managed identity checks. No capability, attempt, command, run, continuation or leader wakeup can be issued from those calls.
- Machine context, recall, attachments, preparation, handoff, shared memory reads and squad activity no longer retain reachable business implementations. Shared runtime knowledge preparation/authorization were reduced to validated permanent refusals; independent project knowledge is owned and preserved by the human-backend slice.
- Only original immutable comment/output, outcome, checkpoint, report and memory-write receipts may be acknowledged. Changed payloads conflict; fresh IDs cannot write. Historical recording reads remain human-authorized and retain frozen provenance without consulting current/deleted resources.
- Stop intent is permanently true for the original termination identity. Original launch termination, sealed proof and recording-seal recovery remain. Unknown termination retains capacity. Settlement neither returns commands to waiting nor creates continuation work.
- Daemon polling runs retained-ledger recovery only. New local work cannot Claim/Permit/prepare/start; host/provider and Linux namespace launch implementations removed. CLI collaboration AI commands remain explicit unsupported boundaries. Ordinary daemon/CLI/provider behavior remains.
- Historical database fixtures import retained facts directly; they never call the retired producers. Positive execution-only tests were retired, while human discussion/attachment/history/permissions, old credential proof, immutable ACK and ordinary AI tests remain. Removed test mappings are adjacent `retired-*-tests*.txt`; exact empty source files removed are in `removed-empty-runtime-files.txt`.

## Main files

Service boundaries and proof/history:
`server/internal/service/collaboration_retirement.go`, `collaboration_runtime.go`, `collaboration_runtime_capabilities.go`, `collaboration_runtime_preparation.go`, `collaboration_runtime_preparation_capabilities.go`, `collaboration_squad.go`, `collaboration_runtime_output.go`, `collaboration_runtime_handoff.go`, `collaboration_handoff_snapshot.go`, `collaboration_memory_runtime.go`, `collaboration_knowledge_runtime.go`, `collaboration_comments_recall.go`, resource/command/control/switch files, groups, execution projection and comments.

Daemon and CLI:
`server/internal/daemon/collaboration.go`, `server/internal/daemon/collaborationrun/{runner,host_runner,controller,controller_linux,preparation,preparation_linux,host_preparation,client,client_preparation,host_handoff,host_knowledge}.go`, `server/internal/cli/collaboration.go`, `server/cmd/multica/{cmd_collaboration,main}.go`.

Regression:
`server/internal/service/collaboration_ai_retirement_test.go`, `collaboration_historical_runtime_test.go`, `collaboration_records_test.go`, retained history/proof/resource teardown tests; `server/internal/handler/collaboration_ai_retirement_test.go`; `server/cmd/server/collaboration_retirement_routes_test.go`; daemon/CLI/cmd retirement tests.

## Isolation and executed evidence

All database tests used `.context/collaboration-human-delivery/run.mjs` and allocation records. The wrapper verifies current_database(), server address and port before invoking Go. Runtime final database `multica_human_mx3ccfh6_runtime_final` and handler allocation were task-owned; no ambient/shared database used. All daemon/CLI/provider tests used `scripts/go-test-with-agent-cli-guard.sh`; no real installed AI CLI or commercial model invoked.

- Service full `retirement-service-final02.log`: **3577 named passes, 0 failures, 18 skips**, entire `./internal/service` including ordinary services. This run preceded the last deletion of unreachable bodies. The post-deletion `retirement-service-final03.log` hit the default10-minute package timeout after1321passes; it also captured two failing parent/subtest entries for the concurrently added source-project regression before the human-backend fix. Human-backend subsequently reports22 focused race passes for that fix (`human-project-move-green-01`). This partial run is a failure, not a completed regression pass; root will run the final full sequenced40-minute race gate.
- Handler full `retirement-handler-full5.log`: **6066 named passes, 0 failures, 53 skips**, entire `./internal/handler`, including admin gate controls and collaboration object privacy. The post-deletion `retirement-handler-full6.log` hit the default10-minute package timeout after4501passes/9skips, with no named test failures before the timeout. This partial run is a failure, not a completed regression pass; root will run the final full sequenced gate.
- Post-deletion R09/R12 focused race `retirement-service-race-final04.log`: **21 named passes, 0 failures, 0 skips**. Twelve Claim + twelve Permit attempts race original proof; no second attempt/token/run. Includes unknown-proof capacity, permanently refused controls, immutable original receipt replay, machine content/preparation/knowledge denial and retained host preparation with revoked viewer denial.
- Daemon/CLI full `retirement-daemon-cli-full7.log`: all seven selected package trees passed; post-prune `retirement-daemon-cli-full8.log` also passed all seven package trees.
- Native macOS exact CI command `retirement-native-macos.jsonl`: **89 named passes, 0 failures/skips**; checker: **9 required native cases passed**. Post-prune `retirement-native-macos-final.jsonl` also passed **89 named cases**, and the checker again passed **9 required native cases**.
- Tagged `agentintegration` compile-only `retirement-native-integration-compile2.log`: passed daemon/collaborationrun, daemon and cmd/multica after removing retired real-provider shared launch experiments; no model execution.
- `go vet` affected service/handler/daemon/CLI/cmd packages: passed (`retirement-go-vet.log`). `git diff --check` scoped backend files: passed.
- Native evidence checker unit tests `retirement-native-gate-unit.log`: passed.
- Compile/vet via `go test -run ^$` passed service, daemon, daemon subpackages, CLI and cmd/multica after final producer deletion. This is compile evidence only, not substituted for business regressions.

Skip classification from this slice’s full green runs: service18 all optional Redis (`REDIS_TEST_URL` absent); handler53 comprise46 Redis,2 opt-in I1 p95,1 live GitHub skill integration,1 triage performance,1 fixture export,1 no HTTP recipes,1 explicitly unimplemented injected500 branch. No collaboration database regression was silently skipped. Root subsequently reports dedicated isolated Redis coverage:68 named passes/0skips across service, handler and router; consult root’s final evidence for that run.

Initial failing runs are preserved in `.context` (not counted as passes): retired positive fixture APIs, missing historical host launch/manifest evidence, stale HTTP malformed-query status assertions, ordinary QA fixture depending on retired registration. These were fixed with raw immutable historical facts or preserved ordinary managed identity. Fixture outbox cleanup now removes only its own event/notification rows via immutable actor identity when a source-deletion test removes the source issue before normal teardown, preventing cross-test orphan delivery failures.

## Integration and remaining verification

Root owns migration890, sqlc generation comparison, full make check, final router run, production Web/Desktop and acceptance matrix. Human-backend owns human lifecycle, collaboration stage retirement, admin/independent knowledge and preserved ordinary-stage rules. This slice makes no claim about those live UI checks.

Final source inventory: no non-test service calls to shared CreateCommand, CreateExecutionGroup, CreateRun, CreateAttempt or CreateBusinessCapability remain. The only non-test CreateCollaborationBusinessEvent call is the termination-authorized recording seal (metadata only). Machine resource/context/preparation and knowledge producer bodies have been deleted. There are no pending code edits or owned test processes from this slice.

Native Linux/Windows are not executed on this macOS machine. CI matrix retains platform-native evidence gates; local namespace recovery/schema tests do not assert an actual Linux launch. Retained unconfirmed installed processes require their original supervisor/daemon evidence; no history is deleted and no stop request is relabeled as confirmed exit.


## Final documentation/entrypoint deletion audit

A final read-only code/CI audit found stale active guidance and corrected only the assigned Markdown:

- `docs/collaboration-host-runtime.zh-CN.md`: replaced launch/gate/consent setup with retirement and original termination recovery; documents immutable ACK, unknown capacity, migration890 forward repair and retained ordinary platform helpers.
- `builtin_skills/multica-working-on-issues/{SKILL.md,references/working-on-issues-source-map.md}`: removed shared control/configuration/typed-report/managed-stage production instructions and links to deleted CLI tests; retained human lifecycle, source history and ordinary stage rules.
- `builtin_skills/multica-creating-agents/{SKILL.md,references/creating-agents-source-map.md}` and `multica-skill-importing/references/skill-importing-source-map.md`: ordinary skill binding/identity semantics remain; legacy invalidation is explicitly retirement bookkeeping with no fresh consent or Resume.
- Parent handled separate product overview/concepts/triggering and offline-upgrade text corrections.

Whole builtin skill/role/agent/squad/autopilot reference scan: **0 broken full or server-relative references to deleted files**. Three basename-only matches were verified to resolve to retained service files, not the removed CLI files. Evidence: `final-doc-audit-deleted-references.json`. Active CI/scripts/desktop scripts similarly contain no full-path references to removed files.

Ordinary process helpers remain reachable: `daemon.go` builds `execenv.PreparationHelperArg` and calls `PrepareIsolated`; `cmd/multica/main.go` dispatches `RunPreparationHelper`. Provider backends still call `startOwnedProcessTree`, which selects ordinary native Unix/Windows ownership. Windows process tree, stdin/argv, execenv and repo checkout CI jobs remain independent of collaboration retirement.

Native gate review:9 common required cases remain, Windows adds5; missing/failed/skipped parent or child evidence fails. Re-checking final macOS JSON passed9 required cases. `final-doc-audit-workflow.log`:13 Node tests pass0skip. `final-doc-audit-builtin-skills2.log`: all5 selected builtin template/frontmatter/working/creating/importing contract tests pass; no DB or model execution. Assigned Markdown `git diff --check` passes. No production semantics or CI modifications in this final audit.
