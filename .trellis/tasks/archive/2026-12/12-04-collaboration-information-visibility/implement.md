# Implementation and verification

User approved the rendered first + third design combination and explicitly asked to proceed. Requirements are converged; no additional UX choice blocks execution.

1. Preserve affected dirty baselines and inspect existing information, notification, route and workflow contracts. Done.
2. Backend lane: implement bounded protected exchange read, SQL selector(s), handler/route and additive notification projection, with focused tests. Own server files only.
3. Core lane: implement exchange transport/parser/query and exact account target, notification optional extension and tests. Own packages/core only.
4. Shared Views lane: implement information panel and workflow slot, compose in detail, exact notification preview/navigation and locales, with tests. Own packages/views only; preserve existing dirty activity/workflow tests and locale changes.
5. Root integrates the three lanes, runs narrow tests, lint/typecheck/static checks, and verifies two-account request → return → later-round → old-notification behavior in a production Web instance. E2E files and task/spec docs are root-owned.
6. Independent check agent reviews scope, privacy, exact pairing/navigation and evidence; repair findings within the approved boundary and rerun affected checks.
7. Update owning specs, write validation/progress, stage only task-owned differences and commit according to Lore if safe separation is possible; otherwise preserve unrelated work and record why task changes remain uncommitted. Complete task journal/archive only when justified by evidence.

## Checks

- Core: focused account, content-schema, exchange-schema/query/API tests; package typecheck/lint.
- Views: information panel, notification page, detail, workflow and navigation suites; locale parity; package typecheck/lint.
- Backend: compile first; isolated, explicitly owned DB for service/handler tests, serial per database; gofmt/go vet on affected scope.
- Browser: production Web, existing account authentication fixtures, fresh task-owned data, exact response/old-round assertions and screenshots at desktop/narrow widths. Do not reuse another test's database or alter the user's development accounts.
- Retain failures and honest limitations; tests against old build bytes do not verify new changes.

## Risks

- Existing history types are strict closed v1; do not extend them in place.
- Latest response is not proof of unreadness or task resolution.
- Multiple existing dirty changes require hunk-level preservation.
- Read/preview must not authorize writes; existing capabilities and locks remain authoritative.
