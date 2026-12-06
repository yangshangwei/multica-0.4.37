# Empty workspace boundary contract

Full legacy run on d425 failed Gap7 at the old inline no-workspace text. The actual dialog contains Target workspace picker; current personal-work-workspace-picker.tsx renders the authorized empty-directory status inside that picker. Open the real picker, assert the unchanged empty-workspace explanation and zero options, Escape back to the still-open dialog, retain absence of Create and open, cancel and compare business state/command rows unchanged. This corrects the test location without weakening the authority or no-write boundary.

Focused E2E typecheck and diff checks pass. Entire boundaries file and both rail cases still require fresh runtime replay after sync. Initial failures and screenshots remain private in clean worktree legacy-full-01.
