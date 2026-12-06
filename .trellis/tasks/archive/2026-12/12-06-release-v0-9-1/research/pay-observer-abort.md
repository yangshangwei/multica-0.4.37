# PAY creation observer: confirmed current-detail cancellation

## Evidence and boundary

The final password PAY run passed Web but failed Desktop in `Traffic.settle()`.
The retained receipt is `dist/qa-v0.9.1/password-collaboration-pay-creation-final-01.log`
in the clean verification checkout. Its failed body read was a GET200 for the
fixture's exact issue detail, with the same request reporting `net::ERR_ABORTED`:

```
path: /api/collaboration/issues/01a24ca6-dd9c-7cb9-8959-ea42f380feea
stage: response_body
request_failure: net::ERR_ABORTED
message: response.body: Protocol error (Network.getResponseBody): No data found for resource with given identifier
```

The collector previously classified only confirmed creation-options GET body
cancellations separately. This change adds the exact nonempty current fixture
issue-detail path to that same bounded rule. It still requires GET, the body-read
stage and the exact request's transport failure. A delayed failure event uses
the existing exact-request predicate and 1000ms limit. No timeout increases,
dependencies, production changes, browser runs or database operations were made.

Foreign issue IDs, subresources and arbitrary API paths are outside the
cancellation allowlist. Write/header failures, unconfirmed failures, other
transport failures and JSON/schema failures remain fatal. Existing listener
scope remains unchanged: unrelated responses are not read and cannot become
successful observations or cancelled-read evidence.

Cancelled reads are retained only in `cancelledReads`. They never populate
`details` or `options`, and the final source/project creation catalog still has
to parse and meet all original assertions before submission.

## Current successful detail requirement

The existing product collector could contain successful data before the later
three-session reload loop. Each successful detail now retains its exact request
start time. Immediately before each session reload, the journey records a time
boundary; `observe()` requires a successfully parsed matching issue response
started at or after that boundary. It then executes the existing complete
`assertIssue()` and actual rendered field assertions. Cancellation alone, a
pre-reload response, a foreign response body or incomplete business fields cannot
admit observation. Existing creation identity, SQL effects, permissions and
no-observer-write assertions are preserved.

## Focused verification

The executable Node test extracts and transpiles the actual `Traffic`,
`trafficErrorMessage`, `assertIssue` and `observe` implementations. Controlled
transport objects exercise current-detail/catalog bodies, delayed exact-request
events, foreign/subresource paths, methods/stages, writes, redaction and final
current complete data requirements. Wire schemas use a strict test boundary;
their field matrices remain owned by the core schema suites. The observation
probe stops when real UI assertions begin; it does not claim browser coverage.

- Before implementation: 19 tests, 14 passed and 5 expected failures reproduced
  missing detail cancellation handling and reuse of stale detail observations.
  Receipt: `dist/qa-v0.9.1/pay-observer-node-red.log`.
- After implementation: `node --test
  e2e/fixtures/collaboration-pay-observation.node-test.mjs
  e2e/fixtures/collaboration-recovery-observation.node-test.mjs`: **37 passed,
  0 failed, 0 skipped**. Receipt: `dist/qa-v0.9.1/pay-observer-node-green.log`.
- `pnpm exec tsc --project dist/qa-v0.9.1/password-tsconfig.json --pretty false`:
  **exit 0**. Receipt: `dist/qa-v0.9.1/pay-observer-typecheck.log`. pnpm reports
  its existing package.json configuration-location warning; no TS diagnostics.

## Integration follow-up

The parent owns a fresh complete Web/Desktop PAY replay after the active
password lane, source integration and release acceptance. No runtime or release
success is claimed here. The original failed receipt remains intact.

The parent should update the cancellation paragraph of
`.trellis/spec/web/frontend/e2e-run-environment.md` to document this narrowly
allowed current-detail GET body cancellation and mandatory post-reload complete
success; that spec file is outside this implementer's assigned write scope.
