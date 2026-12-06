# Collapsed rail Help contract repair

## Failure and scope
The fresh legacy Web/Desktop icon-rail cases still included the removed standalone Help button through dynamic `copy.help` labels in both common and coarse-pointer control lists. This was missed by the earlier literal-button search. Changes are confined to `e2e/sidebar-icon-rail.spec.ts` and the explicitly approved existing `e2e/fixtures/sidebar-navigation.ts` helper.

## Preserved and added acceptance
The common/coarse lists now measure the controls actually present, including the painted avatar hit target. An explicit assertion requires the old standalone Help button to be absent. The rail then proves the current replacement route: avatar keyboard focus and its exact tooltip, ArrowDown into the account menu, ArrowRight into Help and feedback, Docs/Changelog/Feedback focus order, painted and viewport-bounded submenu targets, two-stage Escape focus return, and unchanged avatar position/dimensions. The rail stays64px before, during and after the nested menu. Coarse-pointer targets retain the existing44px minimum and centered16px navigation-icon checks.

The shared helper has one optional `preserveCollapsed` flag. Its default behavior is unchanged. With the flag it selects and verifies the already-visible navigation without toggling or expanding the sidebar, allowing the rail test to reuse the existing avatar/Help path. No product code, timeout, geometry tolerance or existing business assertion was weakened.

## Search and checks
A second search covered dynamic `.help`, `.helpTrigger`, bracket-key references, and English/Chinese literal Help labels across all E2E TypeScript. Remaining Help references are current avatar submenu labels or explicit standalone-button absence checks; no additional stale standalone entry was found.

- Focused TypeScript check includes the rail, helper and all seven previously changed Help callers: passed.
- Scoped ESLint for the two files, using their actual declared dependency package scopes: passed.
- Scoped diff whitespace check: passed.
- No browser, database, build or clean-worktree mutation occurred. The parent must rerun both complete Web/Desktop icon-rail cases against the candidate, including coarse-pointer and Chinese sections, after syncing this repair.
