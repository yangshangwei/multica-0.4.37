# Four-role Web acceptance

## Implemented scope

Owned files:

- `e2e/collaboration-four-role-acceptance.spec.ts`
- `e2e/fixtures/collaboration-four-role-acceptance.ts`

Three explicit opt-in Playwright scenarios reuse exactly four persistent password accounts. Root owns the persistent password API/production Web and runtime identity. Product and project share the source workspace; development and test have no source membership. Native acceptance imports the login-only account loader and uses separate tasks/evidence.

No product code, dependency or global configuration changed. No account/workspace/task/file teardown occurs. Browser contexts alone close. Credentials are immediately saved mode 0600 in `.context/collaboration-four-role-acceptance/accounts.private.json`; the noncredential `manifest.json` lists account IDs, task links and original run outcomes. Failed-attempt tasks remain alongside successful examples.

## Actual passing evidence

All labels below are files under `.context/collaboration-four-role-acceptance/`. Each runtime command loads the root-owned private environment and verifies the exact database before running. Counts refer to three unique top-level scenarios, not their steps.

| Scenario | Passing run | Proof |
| --- | --- | --- |
| Complete four-role business chain | `web-04` first scenario | Product→project→development; information request→product→return; development→test→development→test→development; V1 submit→product return→V2 submit→product exact acceptance. Real notification link opens exact comment. Shared context, uploads/download bytes, actor identities, creator-only acceptance, handler-only submission, pending transfer/status bypass, retained V1/V2 result/basis/file/decision identity, zero commands/runs/dispatches. |
| Seven retained lifecycle/permission samples | `web-06-states` 1 PASS | Waiting information, pending acceptance, returned result, cancelled task, completed/reopened then explicitly transferred and Start work→in_progress, self-result completion, nonmember before join and after removal denied detail/file while prior comment remains. All samples opened and screenshotted. |
| Concurrent intent and response recovery | `web-05` second scenario | Four independent online sessions; stale creator revision409 and former-handler403 cannot overwrite handler; comment draft survives reload; same original comment key yields one comment; real delivery commits but response is aborted, reload recovers original receipt through GET with exactly one UI POST; replay same original delivery leaves one submission; product accepts it; zero execution. |

Canonical complete main task: `01a22f68-f5fe-7c44-87a9-0951f059c81a`.

Actual invitation actor is product; project performs the development transfer. The earlier main evidence phrase compressed both actions under project, but recorded writes and database identities are authoritative. The source evidence phrase now explicitly says “项目转交研发；产品邀请测试”. This is a report-text correction only.

Latest in-progress reopened sample: `01a22f80-9651-7caa-807b-7b0fbda650ac`.

Recovery sample: `01a22f71-7cf6-738a-89d0-6f6e7e9e68d1`.

Latest remaining sample IDs are in the manifest, using the last item for each key. Earlier sample runs are deliberately retained, not edited to look like the latest run.

## First failures and corrections

- `web-01`: setup failed before business UI. Password accounts have no email; email invitations reject an empty email. Corrected setup to supported single-use workspace share link followed by authenticated join. No database seeding or product change.
- `web-02`: notification control was incorrectly selected as a button. Actual contract is the title link in the notification row; corrected selector. Subsequent run proves notification navigation.
- `web-03`: raw same-document `page.goto(currentTaskURL + '#memory')` changed hash without opening the shared-context drawer. Main workflow now uses the real visible Shared context toolbar; separate diagnosis below preserves the finding.
- `web-04`: complete main scenario passed. Samples failed on a raw DTO absence assertion: source-only nonparticipant `write_context` is omitted, not JSON null. Normalized absence with `?? null`, as existing boundary tests do; `web-05` samples passed.
- Root audit found a sample titled “研发处理中” still at todo after transfer; added actual Start work UI and in_progress assertion. Narrow `web-06-states` passed. Main/recovery semantics did not change.

No retries/skips/longer timeouts were used to conceal these failures. Original logs and partial datasets remain.

## Remaining navigation finding D01

`web-deeplink-03` independently exercised the canonical task with a fresh development browser session. `.context/collaboration-four-role-acceptance/deeplink-diagnostic-result.json` records:

| Navigation | Shared-context panel/dialog |
| --- | --- |
| Already on task, raw same-document URL changes only to `#memory` | Both remain hidden |
| Reload that exact URL | Both visible |
| Fresh navigation from about:blank to that exact URL | Both visible |

The current parser recognizes `#memory`; this is an external/hash-only same-document routing edge, not unsupported syntax. Actual toolbar navigation works. No product fix made in the Web test lane because product files are outside its write ownership; root decides the follow-up. This finding must not be erased by the main workflow's toolbar navigation.

The first diagnostic command used stdin with a wrapper that ignores child stdin and executed no probe (`web-deeplink-diagnostic`, exit0); it is not evidence. The next probe (`web-deeplink-02`) waited for a background heading to remain accessibility-visible after a modal opened and timed out. Corrected probe waits for the existing heading including hidden nodes; final `web-deeplink-03` proves the table above.

## Static checks

- `web-typecheck-final` exit0: `pnpm exec tsc -p .context/collaboration-four-role-acceptance/tsconfig.web-e2e.json`, strict config, noUnusedLocals/noUnusedParameters enabled.
- `web-lint-final` exit0: base ESLint with file-scoped invocation classifying `**/e2e/**` as devDependency-allowed test code while keeping `import-x/no-extraneous-dependencies` enforced. Playwright/pg are already declared root devDependencies; core imports use relative source paths. No rule disable or new dependencies.
- Initial direct base lint found four new-file configuration/import issues; two core aliases were replaced with relative imports, and fixture dependency classification uses the explicit test scope. Do not describe initial lint as passing or as existing-file warnings.
- Test collection found exactly three opt-in scenarios. Collection is not business acceptance.
- Final Web source SHA-256 values: `.context/collaboration-four-role-acceptance/web-final-source-hashes.json`.
- Root's standard repository lint retains UI 3 plus Views 27 pre-existing warnings; this narrow Web lane does not claim the whole repository has zero warnings.

The full main passed before the source-only absence normalization and additional sample Start work action. Later changes are limited to those other scenarios, relative imports of the same module, and a string annotation on the request-key helper. Root has independent final database author/event audits; repeating the unchanged main would add data without new verification value.
