# Shared AI test retirement

These E2E suites asserted positive shared runtime/control/stage operation, which is removed by the approved PRD. They are deleted, not skipped. Human-focused suites and mixed history/permission suites are retained and adapted separately. Core/service/router retirement tests replace launch/resume assertions with refusal and no-dispatch assertions.

- `e2e/collaboration-control-journey-desktop.spec.ts`
- `e2e/collaboration-control-journey-web.spec.ts`
- `e2e/collaboration-command-history-web.spec.ts`
- `e2e/collaboration-cross-client-execution.spec.ts`
- `e2e/collaboration-host-installed.spec.ts`
- `e2e/collaboration-host-runtime.spec.ts`
- `e2e/collaboration-host-squad.spec.ts`
- `e2e/collaboration-host-switch.spec.ts`
- `e2e/collaboration-installed-clients.spec.ts`
- `e2e/collaboration-installed-main.spec.ts`
- `e2e/collaboration-knowledge-deployed.spec.ts`
- `e2e/collaboration-lane-close-controls.spec.ts`
- `e2e/collaboration-lifecycle-controls.spec.ts`
- `e2e/collaboration-live-revoke-web.spec.ts`
- `e2e/collaboration-memory-runtime.spec.ts`
- `e2e/collaboration-multi-account-closure.spec.ts`
- `e2e/collaboration-order-export-20261109.spec.ts`
- `e2e/collaboration-order-export-leave-20261109.spec.ts`
- `e2e/collaboration-performance.spec.ts`
- `e2e/collaboration-preparation-records-desktop.spec.ts`
- `e2e/collaboration-preparation-records-web.spec.ts`
- `e2e/collaboration-preview-web.spec.ts`
- `e2e/collaboration-resource-offers-web.spec.ts`
- `e2e/collaboration-resources-web.spec.ts`
- `e2e/collaboration-runtime-output.spec.ts`
- `e2e/collaboration-stage-approvals.spec.ts`
- `e2e/collaboration-stage-execution.spec.ts`
- `e2e/collaboration-timeout-recovery.spec.ts`

Later audit: `collaboration-mention-journeys-{web,desktop}.spec.ts` each lost only the two shared-AI H+A+B+S/partial-resource-refusal cases. Their offline human mentions, original-key deduplication, comment/body edit notifications, privacy and actual Desktop restart remain. The human fixture no longer registers resources or grants.

`collaboration-{business-scenarios,leave-web,terminal-reopen-web,boundaries-web,workbench-web}` retain human flows and remove runtime provisioning/control assumptions. Historical `runtime-handoff-{web,desktop}` retains authorized source API facts, comment pagination/full text, ACL revocation and native deep links, with no run console UI.

## Unreachable fixture removal

The following TS helpers were unreachable from every remaining `e2e/*.spec.ts` import graph. A repository-wide reference search across `.github`, scripts, Makefile, apps, packages, server and E2E confirmed no active script/native-node-test entrypoint. References within this deleted set and unrelated screenshot/test IDs were excluded.

- `e2e/fixtures/collaboration-lifecycle-controls.ts`
- `e2e/fixtures/collaboration-lane-close-controls.ts`
- `e2e/fixtures/collaboration-resource-offers.ts`
- `e2e/fixtures/collaboration-cross-client-execution.ts`
- `e2e/fixtures/collaboration-preview.ts`
- `e2e/fixtures/collaboration-control-journey.ts`
- `e2e/fixtures/collaboration-preparation-records.ts`
- `e2e/fixtures/collaboration-host-squad.ts`
- `e2e/fixtures/collaboration-host-switch.ts`
- `e2e/fixtures/collaboration-resources.ts`
- `e2e/fixtures/collaboration-control-gaps.ts`
- `e2e/fixtures/collaboration-command-history.ts`

Helpers still referenced by CI/native-node tests (host-runtime, installed-main/clients, performance/stats, stage execution/control/approvals, runtime-output, multi-account-closure) were left for the root/runtime audit; deleting them without their entrypoints would break checks.

## Native helper and workflow retirement

After removing the Windows shared-AI opt-in workflow/installer hook and runtime fixture node-test entrypoints, a second source/reference audit removed these exclusively retired producer/helper files. Installed-layout, installed Main ownership/cleanup/discovery isolation, account routing, generic Windows configuration/diagnostic/service ownership tests remain. The retained installed Main controller now only sends human comments and workflow operations; its AI control/cancel/history/run-console commands were removed.

- `e2e/fixtures/collaboration-installed-clients.ts`
- `e2e/fixtures/collaboration-installed-clients.node-test.mjs`
- `e2e/fixtures/collaboration-performance.ts`
- `e2e/fixtures/collaboration-host-runtime.ts`
- `e2e/fixtures/collaboration-host-runtime.node-test.mjs`
- `e2e/fixtures/collaboration-stage-execution.ts`
- `e2e/fixtures/collaboration-stage-execution.node-test.mjs`
- `e2e/fixtures/collaboration-runtime-output.ts`
- `e2e/fixtures/collaboration-stage-approvals.ts`
- `e2e/fixtures/collaboration-performance-stats.ts`
- `e2e/fixtures/collaboration-performance-stats.node-test.mjs`
- `e2e/fixtures/collaboration-stage-control.ts`
- `e2e/fixtures/collaboration-stage-control.node-test.mjs`
- `e2e/fixtures/collaboration-multi-account-closure.ts`
- `e2e/fixtures/collaboration-runtime-output-allocation.mjs`
- `e2e/fixtures/collaboration-runtime-output-allocation.node-test.mjs`
- `e2e/fixtures/collaboration-stage-artifact.node-test.mjs`
- `e2e/fixtures/collaboration-host-provider.go`
- `e2e/fixtures/collaboration-host-provider_test.go`
- `e2e/fixtures/collaboration-memory-provider.go`
- `e2e/fixtures/collaboration-multi-account-provider.go`
- `e2e/fixtures/collaboration-cross-client-provider.go`
- `e2e/fixtures/collaboration-installed-cli-relay.go`

Removed `apps/desktop/scripts/windows-collaboration.mjs` and its shared-Host provisioning server script; extracted the three generic read-only ownership helpers to `windows-service-ownership.ps1` so their existing installer parser tests remain. Windows installer/business/update workflow gates stay present.
