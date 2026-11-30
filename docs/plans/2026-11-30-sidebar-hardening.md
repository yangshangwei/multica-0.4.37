# Sidebar hardening implementation plan

**Goal:** Resolve the seven findings in `.impeccable/audit/2026-11-30-sidebar.md` while preserving the navigation destinations and visual system.

**Authorization:** User requested the audit recommendations be implemented, explicitly without a new Trellis task. Continue directly; no task directory or approval handoff.

**Architecture:** Keep business pin reads, navigation and reorder mutations in `packages/views/layout/app-sidebar.tsx`. Reuse Base UI menus for named pin actions and dnd-kit for dedicated pointer/keyboard drag handles. Keep sidebar geometry, drawer semantics and width controls in `packages/ui/components/ui/sidebar.tsx`; generic UI remains independent of Core. Existing routes, capability gates and account/workspace boundaries stay authoritative.

**Tech stack:** React, TypeScript, TanStack Query, Base UI, dnd-kit, Tailwind, Vitest; compiled Chromium fixture for visual/input verification.

## Change boundary and sequence

1. Pin interactions and recovery: add failing behavioral regressions; replace nested hover-only span with sibling action menu (move up/down/unpin), isolate dragging to a named handle with keyboard support, clear/synchronize drag state on every terminal path, preserve cached transient-error rows and show cold-error retry without exposing denied data. Own app-sidebar pin sections, focused tests and en/zh-Hans layout strings.
2. Sidebar primitive: add failing regressions for expanded state, keyboard resize and drawer dismissal/focus. Add stable controlled IDs, localized compact close/header, accessible resize semantics, and reusable click-based width settings for the existing Help menu. Own sidebar primitive, related tests and en/zh-Hans ui strings.
3. Menu adaptation: reuse existing controls and add consistent compact/any-coarse target sizes to sidebar menus, group headings and footer controls. Wire width settings in Help. Avoid changing global menu density outside this surface.
4. Integration checks: run focused regressions and locale parity; run lint and TypeScript on touched packages. Inspect compiled desktop/mobile, light/dark layouts and keyboard/touch paths in one batched round; fix concrete findings in one batch and confirm once.
5. Record verification, remaining limits and navigation contract additions. No commit or unrelated product changes are needed for this request.

## Verification criteria

- Each pin can be opened independently of named actions; keyboard and pointer actions can reorder/unpin without navigating. Long labels do not hide controls.
- Cancelled or no-op drag adopts the latest query data; later updates still render. A subsequent ordinary click works.
- Recoverable pin errors retain known data or offer retry; permission/not-found branches do not expose stale protected content.
- Width is bounded and persisted for pointer, keyboard and click controls; cancellation retains committed width.
- Compact close is localized and restores opener focus; the trigger exposes current expanded state and a valid target while displayed.
- Touch controls are at least 44px in compact/coarse contexts; desktop density and active/hover semantics remain consistent.
- Existing sidebar, scope-navigation and translation tests keep passing. Real input evidence is distinguished from JSDOM and viewport-only checks.
