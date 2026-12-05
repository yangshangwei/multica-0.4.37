# Implementation plan

1. Research existing preference/window/theme paths and approved reference.
2. Implement opt-in ten palettes and material/heading hooks; preserve semantics and geometry.
3. Implement validated persistent appearance bridge, startup colors and cross-window synchronization, with regression tests.
4. Add desktop appearance thumbnail controls and localized labels, preserving shared settings behavior.
5. Run scoped tests, lint, typechecks and desktop production build. Review cross-layer behavior independently.
6. Launch isolated actual Electron renderer with existing fixtures/runtime where feasible; capture all palettes, detail, settings, menus/dialogs, persistence/system/first paint evidence. Record limitations precisely.
7. Update desktop appearance spec, task validation and journal; wrap up only task-owned files.

No broad refactor or cleanup is planned. Existing dirty files and runtime profiles are protected.

## Completion
All seven steps executed. See validation.md, research/check.md and research/changed-files.txt. User-authorized autonomous wrap-up applies; unrelated working tree edits remain excluded.
