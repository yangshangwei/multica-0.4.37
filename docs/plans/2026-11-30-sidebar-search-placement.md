# Sidebar search placement

User approved the proposed placement directly; reuse this session without a new
Trellis task. Keep the existing workspace-scoped search palette and shortcuts.

## Change boundary

The current search sits above the workspace picker and disappears in icon mode.
Move it immediately below the picker and above New issue. On desktop, those
controls remain outside the scrolling navigation; Chat, personal links, groups
and pins stay reachable in the directory. Compact navigation keeps its existing
single scrollport so short windows and native zoom cannot lose the directory.

The behavior belongs in shared `AppSidebar` composition and `SearchTrigger`.
Only add a narrow shared Sidebar focus option if real Sheet-to-search focus
handoff needs it. Preserve route-owned workspace identity: account previews must
not mount workspace search or resource queries. Preserve counts, existing
destinations, ordinary creation, help/footer and collaboration restoration.

## Implementation and verification

1. Add focused regressions for picker/search/create order, fixed desktop controls,
   retained compact scrolling, icon search and inactive-workspace gating.
2. Recompose the shared sidebar using existing controls and query owners; keep
   the search trigger accessible in both presentations with the shortcut tooltip.
3. Verify compact search closes navigation and focuses the actual palette input;
   preserve ordinary drawer and collaboration focus behavior.
4. Run focused sidebar/search tests, scoped lint and consumer typechecks.
5. Extend the existing compiled browser fixture with the real search trigger and
   palette. Inspect desktop, icon rail, narrow/dark and short-window states in one
   batch; exercise keyboard and touch, scrolling and input focus. Fix concrete
   findings together and confirm at most once. Record evidence and spec contracts.

No search backend, search result semantics, new dependency, global state or
unrelated navigation redesign is needed.
