# Independent planning review

Date: 2026-12-06. Reviewer: native child agent `plan_review_retry` using the inherited model. Scope: planning documents and targeted source inspection only. No product code or tests were executed or changed.

## Verdict

**Ready for final planning approval; no remaining blocking planning findings.** The parent incorporated both dismissal clarifications below, and this reviewer reread the changed PRD R4/AC4, design pending-edits section and implementation W3/W4. The six-row menu, account-independent personal panel, existing-settings extraction, platform appearance slot, help admission rules and compact focus approach are coherent and bounded. No additional user interview is needed beyond explicit approval of the final summary, provided that summary names the new side panel and save-on-close behavior.

## Required clarifications

### P2 — Close must settle the latest revision, including a revert during an earlier save

`design.md:62` initially allows immediate close for an unchanged draft. However, unchanged relative to current auth state does not prove no pending write: start from A, save B in flight, revert draft to A, then close. The initial savedValue still reads A, but the outstanding write can still commit B. Also, editing after the guard has captured its draft can leave newer text unsaved when the older save succeeds.

Evidence: `packages/views/settings/components/use-auto-save.ts:74–85` intentionally checks an in-flight save before equality and queues the requested value; `:99–112` can launch a queued save after the earlier operation settles. A host-level equality shortcut must not bypass that ordering.

Required contract: an unchanged fast path is valid only when no debounce, queued or in-flight write can change the persisted result. A close/section-change transaction must settle the latest edit revision, either preventing edits during that transaction or checking the revision again after await. Superseded/false saves keep the panel open. Add explicit A→B-in-flight→A→Close and edit-during-close tests.

Resolution verified: `design.md:62` now covers latest revision, settled unchanged fast path and false/superseded handling. PRD R4/AC4 and W3 name pending A→B→A and edit-during-close evidence. **Addressed in plan.**

### P2 — Save-before-close needs an escape when a request never settles

`design.md:64` initially makes discard unavailable while a write settles, while also requiring that the user not be trapped indefinitely. The existing profile call does not establish a bounded settlement time: `packages/core/api/client.ts:2688–2695` calls the ordinary fetch path; `:2489–2497` combines endpoint/caller abort signals but supplies no deadline for updateMe.

Required contract: either bound that request locally or provide an explicit leave-pending path that distinguishes an unknown server result from discarded local edits. Do not claim that closing cancels a request already sent, and do not introduce a global API timeout refactor for this task.

Resolution verified: `design.md:64`, PRD R4/AC4 and W3 now specify Continue waiting / Close after 10 seconds, with save-result-unconfirmed wording. Explicit close cancels unissued debounce/queued work only, applies session-owner checks to late responses, and reconciles profile on a fresh open. `ApiClient.getMe` exists at `packages/core/api/client.ts:2654` and accepts bounded request options. Implementation must ensure stale/unmounted callback publication and queued writes follow that policy and test never-settling request, late completion and reopen cases. This is a UI recovery timer, not a focus-repair timer or claim of request cancellation. **Addressed in plan.**

## Nonblocking verification corrections

- All specifically named views and desktop Vitest files in `implement.md` exist. The package typecheck/lint scripts and Playwright chromium project exist.
- `packages/ui/package.json:6–9` has no test script. The filtered package test command must not be reported as an independently passing UI test suite. UI sidebar primitive behavior currently has tests in `packages/views/layout/sidebar-accessibility.test.tsx`, `sidebar-resize.test.tsx` and `help-sidebar-width.test.tsx`; name/run those through views when width composition changes.
- The command list only explicitly invokes `e2e/sidebar-display-mode.spec.ts`, while the plan correctly asks for native restart/System persistence evidence. Add the new avatar-menu/native journey command once its file exists, or explicitly use/extend `e2e/desktop-appearance.spec.ts` where that evidence is owned. Do not treat renderer-only selection as native persistence proof.
- “Six rows” is visual information architecture. Theme contains three menuitemradio controls; assertions should not demand six total ARIA menuitems. Keep native menu radio semantics and test keyboard order directly.
- When implementing the unconfirmed-result escape, a fresh getMe while the original write is still pending is not proof that the old request failed. Keep that uncertainty visible and ensure a late completion cannot overwrite a newer reopened edit's presentation; use the pending request/edit generation as well as authentication ownership. This is part of the planned latest-revision/late-result tests, not a new synchronization feature.

## Confirmed sound decisions

- Personal actions avoid fabricated workspace routes/providers and do not mount all of PreferencesTab in account scope.
- General preference extraction is reused by both hosts; workspace issue-create fields remain on the existing full settings page.
- Desktop skin content is injected through a platform slot and retains native persistence authority; Web omits it.
- Help contents share one implementation, preserve real version data/Menu.Group ancestry and omit workspace-only documentation links without an actual route workspace.
- Mode changes preserve page/draft/width behavior; width retains existing expand-on-commit semantics and the plan explicitly handles replaced triggers.
- Compact handoffs close the outgoing menu/drawer focus trap, mount secondary surfaces outside responsive Sidebar replacement, and return focus to a visible avatar or sidebar toggle.
- Intentional relocation of mode controls is recorded as a spec/test update rather than hidden drift.

## Review limit

This is a source-grounded planning review. It establishes neither runtime correctness nor visual acceptance. Those remain W1–W5 execution work after the user's final implementation approval. The parent may append resolution status after updating the owned planning documents.
