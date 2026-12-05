# Verification environment reading index

Planning-only pointer, 2026-12-04. This file does not replace the authoritative specs or authorize test execution. The full Web environment spec is currently larger than Trellis's 65,536-byte injection limit; use this bounded index so its tail is not silently omitted.

Before W4, read the relevant complete sections of `.trellis/spec/web/frontend/e2e-run-environment.md` directly from the checkout. Locate headings afresh; line numbers drift:

- `Rule`, `Exact allocation selection and database fixture identity`, `Native renderer origins in make check`: production Web and the actual candidate renderer/API/DB ownership.
- `Password acceptance startup configuration`, `Password actors and managed profile prerequisites`: separate password environment, actual onboarding and authenticated synthetic actors. No live Agent CLI execution is needed for this task.
- `Recording a run`, `Branch and fault-injection runs`, `Collaboration drawers and visible authorization assertions`: source/runtime identity, truthful fault evidence and actual UI assertions.
- `Complete local gate: Desktop and Collaboration prerequisites` and its children: default legacy gate versus separately allocated password/admin/recovery acceptance; pass/fail/skip/not-run inventories.

For Go allocations and start/final provenance audits, read `.trellis/spec/server/database-test-isolation.md` and `.trellis/spec/server/verification-environment.md` (already included in check context). The current task's `implement.md` environment table and V18–V24 specify the required behavior; they are not proof those checks have run.

Inspect `scripts/check.sh` in the chosen dependency baseline before launching. It currently writes legacy authentication and disables platform management. Required password/admin cases cannot be counted as passed merely because that default gate skips them. Real Electron requires a native process bound to the verified renderer/preload/Main artifacts; serving the renderer in a browser is insufficient. Pin old compatibility artifacts and use separate databases; never attach an old writer to converted data.

If a needed section is unavailable or truncated, load it explicitly before admitting the relevant run. Do not reuse command allocations or passing results from another task without current source/environment identity validation.
