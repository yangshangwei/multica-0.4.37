# Popup Maximize and Long-text Editing Implementation Plan

**Goal:** Give Web/Desktop dialogs and drawers consistent maximize/restore controls and useful long-text editing space, following the 2026-12-03 audit.

**Architecture:** Keep Base UI popup/focus/lifecycle ownership and existing editor instances. Add the shared geometry and controls in `packages/ui`, then adapt audited business forms to fixed headers/actions and scrolling, growing bodies. Keep ephemeral size state local; do not add dependencies, stores, API changes or native-mobile changes.

**Tech Stack:** React, Base UI, Tailwind CSS, i18next, Vitest, existing Electron preview.

The user authorized planning followed by immediate implementation, without creating a Trellis task. This document is the implementation checklist, not a new task record. Existing unrelated working-tree changes must be preserved. Do not commit other work.

## 1. Shared popup behavior

- Update `packages/ui/components/ui/dialog.tsx`, `sheet.tsx`, `alert-dialog.tsx`, shared popup sizing helpers as needed, and shared `styles/base.css`.
- Support optional controlled `maximized` / `onMaximizedChange`; default built-in maximize button; `showMaximizeButton={false}` for custom headers which provide their own control.
- Export a reusable `DialogMaximize` button for custom dialog headers, using the owning popup's state. Existing custom size controls may instead use controlled props.
- Shared maximized geometry uses viewport gutters and dynamic height, overrides legacy width/position classes, and disables Electron dragging for interactive popup surfaces.
- Preserve refs, hidden/inert behavior, retained portals, nested popups, final focus, cancel semantics and editor identity. Maximize buttons are `type=button`, named, stateful and touch accessible.
- Add English/Chinese labels under the UI locale. Keep compact confirmation defaults and make maximize available without changing confirm/cancel behavior.
- Meaningful regression coverage: maximize/restore retains input and DOM identity; controlled sizing; independent nested dialog state; retained closed popup stays hidden; maximizing does not submit/close; controls remain accessible.

## 2. Collaboration workflows

- Update `packages/views/collaboration/{workflow,source-bridge,creation-form,detail-auxiliary,personal-work-issue,personal-work-source,personal-work-revision,memory-panel,attachment-panel}.tsx` as needed.
- Existing creation maximize uses shared viewport geometry and keeps its draft/AI sizing behavior.
- Fixed heading/actions and scrolling body for workflow and source-bridge forms; increase primary long-text minimum height and let it grow when maximized.
- Add a custom maximize control to the retained auxiliary drawer. Adapt personal-work/result/revision forms and content previews to use their additional space.
- Run existing behavioral tests; add narrow regression coverage only where new wiring/identity behavior is otherwise unprotected. Do not rewrite existing workflow tests modified by another ongoing task.

## 3. Ordinary tasks, projects and other forms

- Ordinary creation: `modals/{create-issue-dialog,create-issue,quick-create-issue}.tsx`; route existing size state through the shared geometry and keep one popup/editor instance.
- Project creation: `modals/create-project.tsx`; remove 80/160px description ceiling, retain project fields and upload ownership.
- Agents and squads: `agents/components/{create-agent-dialog,instructions-editor}.tsx`, `squads/components/squad-detail-page.tsx`; grow long text, avoid duplicate scrolling, supply a persistent field label.
- Quick actions: `settings/components/quick-actions-tab.tsx`; bound viewport and fix heading/actions while prompt scrolls.
- Skill/MCP/triage/runtime forms: adapt the audited creation/editing controls to larger minimums and shared maximize; preserve validations, drafts and recovery.
- Existing custom-header dialogs (automation, skill/runtime creation, source-context, transcript, preview, navigation sheets) must not receive duplicate/overlapping controls. Reuse shared controls or controlled geometry and reserve header space.
- Fix the ordinary-task metadata dialog's breakpoint width override.

## 4. Verification and documentation

- Run targeted baseline/regression suites before and after behavior changes; test meaningful preservation and submission semantics, not class strings alone.
- Run UI/views typechecks, affected lint, applicable existing business suites and locale parity; follow with Web/Desktop typechecks for public UI interface compatibility.
- Inspect the current Electron preview with native clicks: ordinary and collaboration creation maximize/restore, workflow long text, project/agent/quick-action layout, nested input and closing. Check useful editor space, visible actions and viewport bounds. Record visual verdict and remaining verification limits.
- Run impeccable detector once over the final changed UI scope; review findings rather than equating its output with complete UX coverage.
- Update the shared popup spec and this checklist with concrete evidence. Report changed areas and any remaining risks. No deployment or automatic backend mutation.

## Progress

- [x] Audit and implementation boundary reviewed.
- [x] Shared popup controls and geometry.
- [x] Collaboration forms.
- [x] Task/project and other long-text forms.
- [x] Tests, typechecks, affected-file lint and scoped desktop visual verification (limits below).
- [x] Spec and final evidence.


## Completion evidence

- Final views regression selection: 38 files, 848 tests passed. Desktop daemon suites: 2 files, 19 tests passed. Total: 40 files / 867 tests.
- Final typecheck passed for `@multica/ui`, `@multica/views`, `@multica/web` and `@multica/desktop`.
- Native Electron preview at approximately 1920×1002: ordinary create maximizes to viewport gutters; maximize/restore/close work; collaboration completion text expands from its old 112px to at least 240px, remains usable with 32 paragraphs, and retains content through restore; project description uses enlarged remaining space; nested parent-task picker leaves search input unobstructed, maximizes independently and Esc returns to the original form.
- All test text was cleared without submitting business data. The original agent creation mode and the pre-verification statistics page were restored.
- The dev preview briefly hit a SidebarProvider error during concurrent hot reload; a normal in-app reload recovered and subsequent checks passed. This was not reproduced after the final source settled.
- Impeccable final static scan covered 43 changed UI targets. No primary findings; one advisory about an existing onboarding bounce easing outside this change was retained.
- Evidence: `artifacts/qa/popup-maximize-20261203/`. No Trellis task, dependency, backend/schema change or deployment was created. The user subsequently authorized committing this completed change.
- Limits: no full production build or complete end-to-end suite; no physical mobile, browser/OS matrix, dark-theme matrix or every-popup manual walkthrough. Shared behavior is tested with actual Base UI primitives; native screenshots verify representative desktop layouts, not all responsive combinations.

Affected-file ESLint passed with zero errors. Two pre-existing hook dependency warnings remain in `packages/views/projects/components/project-detail.tsx` (lines 154 and 263); those hooks were not changed. `git diff --check` passed.
