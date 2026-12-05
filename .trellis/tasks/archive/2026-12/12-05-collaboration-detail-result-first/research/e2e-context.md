# Bounded E2E context for Scheme A

This is an injection-sized digest for this task, not a replacement for `.trellis/spec/web/frontend/e2e-run-environment.md` (currently larger than the context injection file limit). Consult that authoritative source's relevant sections if runtime ownership or setup fails. Verified against `playwright.config.ts`, `e2e/collaboration-detail-journey.spec.ts`, its same-named fixture, and the existing history/navigation research on 2026-12-05.

- Playwright starts no services. Use production Next, not `next dev`; route compilation must not be confused with UI failures.
- Allocate/configure an owned API, test DB, production Web, and built native renderer. Verify listener ownership and commit/source/artifact provenance before fixture writes. Do not adopt or stop another session's service.
- Root config has one `chromium` project. The detail spec loops over `web` and `desktop` and starts real Electron through the existing fixture. There is no Playwright project named `electron`.
- `COLLABORATION_DETAIL_PROVENANCE_FILE` is required by the spec; absence skips the journey and is not a pass.
- Its fixture also requires `COLLABORATION_DETAIL_TASK` and `COLLABORATION_DETAIL_ALLOCATION_FILE`, current source hashes/commit, matching owned service endpoints, explicit loopback database, valid authentication setup and native assets. See `detailJourneyProvenance` in `e2e/fixtures/collaboration-detail-journey.ts` for the full shape; do not invent a permissive permit.
- Global scope tests require `COLLABORATION_E2E_API_URL` and `DATABASE_URL`; native cases also require `COLLABORATION_ELECTRON_RENDERER_URL`. Preserve environment mode requirements rather than weakening skip/assertions.
- Reuse `seedDetailJourney`, `captureJourney`, and `assertJourneyScopeRestoration`. Screenshots wait for fonts/finite animations/paint and assert intended anchors are within the actual scroll viewport. Electron uses compositor capture.
- Keep exact 620px/800px restoration assertions; scoped historical anchors do not replay on Back/Forward or scope resumes. Update history selectors to the new history region without dropping evidence assertions.
- Capture desktop, narrow actual detail container, 390px, long content and enlarged text in bounded batches. Preserve realistic protected files and unknown-result recovery; no real user or agent execution is needed.
- Focused command after verified preparation: `make env-exec ARGS="-- pnpm exec playwright test e2e/collaboration-detail-journey.spec.ts e2e/global-scope-navigation.spec.ts --project=chromium --workers=1 --retries=0"`.
- The broader `make check` owns isolated allocations and builds; do not assume its generated env automatically satisfies this task's explicit detail-provenance permit. Record every executed, skipped, failed and unexecuted case separately.

This planning turn ran no product tests or services. The digest is setup guidance, not acceptance evidence.
