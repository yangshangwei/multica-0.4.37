# Component Guidelines

> How components are built in this project.

---

## Overview

<!--
Document your project's component conventions here.

Questions to answer:
- What component patterns do you use?
- How are props defined?
- How do you handle composition?
- What accessibility standards apply?
-->

(To be filled by the team)

---

## Component Structure

<!-- Standard structure of a component file -->

(To be filled by the team)

---

## Props Conventions

### Preserve native popup visibility defaults

Base UI merges caller props after its own lifecycle props, including keys whose
value is `undefined`. For a retained `DialogContent keepMounted`, Popup and
Backdrop own `hidden: !mounted`. A wrapper must omit its visibility overrides
while `PopupVisibilityProvider` is visible; forwarding `hidden: undefined`
replaces native `hidden: true` and leaves a closed drawer and backdrop onscreen.

Preserve caller props first, then add suppression only while the enclosing
surface is hidden:

```tsx
<DialogPrimitive.Popup
  {...props}
  {...(!visible ? { hidden: true, inert: true, "aria-hidden": true } : {})}
/>
```

Use the same omission rule for Backdrop's `hidden`. Do not fix a retained
drawer by removing `keepMounted`: its editors and pending operations need that
lifetime. Preserve native open-state ownership and hidden-surface final-focus
suppression. `hidden={visible ? undefined : true}` still supplies the key and
is not equivalent to omitting it.

The real-primitive collaboration auxiliary tests must assert the full popup and
backdrop are hidden before first open and after closing, the close control leaves
the accessibility tree, focus returns, and reopening preserves the same editor
and its draft. A hidden body panel alone does not prove the drawer closed.

---

## Styling Patterns

### Nested tabs

Base UI puts `data-orientation` on each tab list and tab. Orientation-dependent
styles must read that local attribute (`data-[orientation=horizontal]:...` or
`data-[orientation=vertical]:...`), rather than a named ancestor group. A vertical
Settings root may contain a horizontal MCP catalog; an ancestor group selector
matches both roots and turns the inner list vertical. Keep consumer height and
indicator overrides on the same local variants so `cn` can merge them.

Validate nested orientation with real layout geometry, not jsdom class-string
assertions. `e2e/mcp-desktop.spec.ts` checks that the two catalog tabs share the
same y-coordinate under Settings, after reproducing a 44px difference before
the fix. Its native window checks also cover the standalone and agent-dialog
contexts.

<!-- How styles are applied (CSS modules, styled-components, Tailwind, etc.) -->

(To be filled by the team)

---

## Accessibility

<!-- A11y requirements and patterns -->

(To be filled by the team)

---

## Common Mistakes

<!-- Component-related mistakes your team has made -->

(To be filled by the team)


### Shared popup maximization and long-text layout

`DialogContent`, `SheetContent` and `AlertDialogContent` provide maximize/restore
controls by default. Their `maximized` / `onMaximizedChange` props support existing
controlled business sizing; otherwise size is local and resets only after Base UI
accepts and completes closing. Do not remount editors or change their keys to resize.
The canonical behavioral suite is `packages/views/common/popup-maximize.test.tsx`.

Custom headers set `showMaximizeButton={false}` and render `DialogMaximize` or
`SheetMaximize` beside their own close control, or keep an existing controlled
size button. Hiding the built-in close button does not hide maximization. Reserve
space explicitly for nested/nonstandard headers; the default CSS only reserves
space for direct visible standard header/title children. `CommandDialog` owns
its search-row reservation so inline commands remain unchanged.

Shared `data-popup-size` / `data-maximized` geometry in `styles/base.css` wins over
legacy important sizing utilities only when maximized, uses dynamic viewport
units with 1rem gutters, and opts out of Electron dragging. Never force `display`
in those overrides: retained Base UI popups and backdrops own their hidden state.
Keep normal overflow/size defaults overridable by business layouts.

Long forms use fixed nonshrinking headers/actions and a `min-h-0` scrolling body
(`DialogBody` is available). Grow the main editor with available space; do not
leave an 80/160px or 320px ceiling inside a maximized dialog. Validate real compiled
geometry and native pointer delivery, since jsdom cannot prove viewport fit.
Size toggles must preserve input identity, drafts, upload state, validation errors
and submit/cancel behavior; resizing never submits a form.
