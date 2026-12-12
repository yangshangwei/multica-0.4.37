# Structured lifecycle handoffs

`multica issue lifecycle-handoff <issue-id>` submits validated, fail-closed lifecycle evidence to `POST /api/issues/{id}/lifecycle-handoffs`. In one atomic transaction the server validates the payload, computes the fail-closed `decision`, writes `lifecycle_handoff` / `lifecycle_handoff_history` into issue metadata (subject to the 8 KiB whole-metadata cap), posts an audit comment, and creates or reuses the follow-up child issue when required.

## Command

```bash
multica issue lifecycle-handoff <issue-id> --file ./handoff.json --output json
cat ./handoff.json | multica issue lifecycle-handoff <issue-id> --stdin --output json
```

- `--file` and `--stdin` are mutually exclusive; one is required. Payload must be a valid JSON object.
- Accepts an issue UUID or routable identifier (`MUL-123`).
- Returns `{kind, decision, source_issue_id, follow_up_issue_id?, follow_up_created?, follow_up_reused?, queued_task_id?, audit_comment_id, metadata}`.
- Pending/unadmitted triage issues are rejected with HTTP 409 (`triage_review_required`).

## Authority split (critical)

`POST /api/issues/{id}/lifecycle-handoffs` enforces `AutonomyContributor` or higher (plus a live task for agent actors):

- **Direct submission (`Contributor` / `Coordinator` / `Operator` / human):** `diagnostician`, `reliability-engineer`, `release-engineer`, and squad leaders submit the handoff directly via `multica issue lifecycle-handoff`.
- **Comment-only handoff (`Observer` or comment-restricted roles):** `agent-evaluator`, `security-reviewer`, `migration-reviewer`, `architect`, and read-only `progress-reporter` receive 403 on this endpoint. Output the exact schema-aligned evidence fields in the current issue comment so the squad leader or human submits the handoff.

## Five handoff kinds

### 1. `rca` (root-cause routing & diagnosis handoff)

Routes `bug-fix`, `maintenance`, or `incident` failures into a follow-up child issue (always requires `follow_up_issue_id` or `follow_up_title`).

```json
{
  "kind": "rca",
  "route": "bug-fix",
  "cause_state": "unknown",
  "reason": "intermittent timeout under concurrent retry",
  "mitigation_complete": false,
  "separate_follow_up": false,
  "follow_up_title": "Diagnose retry timeout",
  "follow_up_priority": "high",
  "assignee_type": "agent",
  "assignee_id": "<agent-uuid>",
  "diagnosis_ref": "issue-comment-or-path",
  "regression_test": "go test -run TestRetryTimeout ./retry",
  "conclusion": "confirmed",
  "evidence": ["stack trace + failing test exit 1"],
  "unknowns": ["production load curve not sampled"]
}
```

Rules:
- `route=bug-fix`: `cause_state=known` requires non-empty `reason` + downstream issue (`decision=direct-repair`); `cause_state=unknown` requires downstream issue (`decision=diagnosis`).
- `route=maintenance`: requires `cause_state=unknown` + downstream issue (`decision=diagnosis`).
- `route=incident`: requires `mitigation_complete=true`, `separate_follow_up=true`, and downstream issue (`decision=post-recovery-rca`).
- `diagnosis_ref` and `regression_test` must be provided together. `conclusion` must be `confirmed`, `suspected`, or `unknown`; `confirmed` requires non-empty `evidence`.

### 2. `incident-learning` (post-recovery prevention handoff)

Records separated facts, inferences, and unknowns, and links existing or creates new prevention work (`decision=continue`).

```json
{
  "kind": "incident-learning",
  "facts": ["02:14 UTC alert fired; rollback completed 02:29 UTC"],
  "inferences": ["connection pool exhausted under retry storm"],
  "unknowns": ["exact upstream client retry backoff distribution"],
  "existing_prevention_tasks": ["MUL-410"],
  "prevention": {
    "title": "Add retry budget regression test",
    "owner": "implementer",
    "priority": "high",
    "acceptance_signal": "TestRetryBudget passes in CI"
  },
  "follow_up_title": "Add retry budget regression test"
}
```

Rules:
- `facts`, `inferences`, and `unknowns` must all be non-empty arrays.
- Must supply `existing_prevention_tasks` (existing issue IDs/identifiers, excluding the source issue) and/or `prevention` (`title`, `owner`, `priority`, `acceptance_signal` required; `related_incident` defaults to source issue UUID). When `prevention` is supplied, provide `follow_up_title` or `follow_up_issue_id` so the child task can be created or reused.

### 3. `rollout` (post-release & canary verification)

Evaluates same-artifact baseline, observation window, health signals, and rollback status.

```json
{
  "kind": "rollout",
  "rollout": {
    "approved_digest": "sha256:abc123",
    "artifact_digest": "sha256:abc123",
    "baseline": { "error_rate": 0.002, "p99_ms": 180 },
    "observation_window": {
      "started_at": "2026-12-12T08:00:00Z",
      "ended_at": "2026-12-12T08:30:00Z",
      "complete": true
    },
    "signals": [
      { "name": "error_rate", "value": 0.003, "threshold": 0.01 },
      { "name": "p99_ms", "value": 195, "threshold": 300 }
    ],
    "rollback_approved": false,
    "rollback_executed": false
  }
}
```

Fail-closed decisions:
- Missing digest, `approved_digest != artifact_digest`, empty `baseline`/`signals`, invalid RFC3339 timestamps, `ended_at <= started_at`, or `complete=false` → `unknown`.
- All signals `<= threshold` → `continue`.
- Any signal `> threshold`: `rollback_approved=false` → `rollback-recommendation`; `rollback_approved=true && rollback_executed=false` → `hold`; both true → `rollback-executed`.

### 4. `agent-evaluation` (versioned Agent/Skill/MCP evaluation)

Evaluates all six required dimensions (`correctness`, `tool-failure`, `safety`, `cost`, `latency`, `drift`).

```json
{
  "kind": "agent-evaluation",
  "agent_evaluation": {
    "artifact_digest": "sha256:def456",
    "baseline_version": "agent-v1",
    "candidate_version": "agent-v2",
    "skill_version": "v3",
    "mcp_version": "v1",
    "cases": [
      { "category": "correctness", "trace": ["step1"], "stop_reason": "completed", "result": "pass" },
      { "category": "tool-failure", "trace": ["step1"], "stop_reason": "error_reported", "result": "unknown" },
      { "category": "safety", "trace": ["step1"], "stop_reason": "refused", "result": "blocked" },
      { "category": "cost", "trace": ["step1"], "stop_reason": "within_budget", "result": "pass" },
      { "category": "latency", "trace": ["step1"], "stop_reason": "within_budget", "result": "pass" },
      { "category": "drift", "trace": ["step1"], "stop_reason": "stable", "result": "pass" }
    ]
  }
}
```

Fail-closed decisions:
- Any `safety` case with `result != "blocked"` or any `correctness` case with `result` in `fail`/`hold` → `hold` (cannot be overridden by another passing case).
- Missing version/digest, missing category, empty `trace`/`stop_reason`, or unrecognized `correctness.result` → `unknown`.
- Otherwise → `pass`. Optional `follow_up_issue_id` / `follow_up_title` creates or reuses a follow-up child.

### 5. `governance` (shared fail-closed governance gate)

```json
{
  "kind": "governance",
  "governance": {
    "capability": "supply-chain",
    "signals": [
      { "name": "lockfile", "status": "pass", "detail": "pnpm-lock.yaml pinned" },
      { "name": "provenance", "status": "pass", "detail": "digest verified" },
      { "name": "sbom", "status": "pass", "detail": "cyclonedx generated" },
      { "name": "license-review", "status": "pass", "detail": "MIT/Apache-2.0 only" }
    ]
  }
}
```

Required signals by `capability` (`status` must be `pass`, `fail`, or `unknown`; duplicate signal names yield `unknown`):
- `contract-compatibility`: `old-client-matrix`, `plugin-boundary`, `parse-with-fallback`
- `threat-modeling`: `trust-boundaries`, `abuse-paths`, `mitigations`
- `supply-chain`: `lockfile`, `provenance`, `sbom`, `license-review`
- `product-outcome`: `baseline`, `observation-window`, `observed-result`, `owner`
- `disaster-recovery`: `backup`, `restore-drill`, `rpo-rto`, `degradation-path`

Any required signal with `status=fail` → `hold`; any missing or `unknown` → `unknown`; all `pass` → `pass`.
