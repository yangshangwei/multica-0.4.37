# D6 test implementation checkpoint

Owned test files:
- e2e/fixtures/triage-quick-confirm.ts
- e2e/triage-quick-confirm.spec.ts
- e2e/triage-quick-confirm-desktop.spec.ts
- server/internal/handler/triage_test.go (only TestTriageExecutionFailureKeepsAcceptanceAndContext)

Five real-product journeys are registered: Web EN, Web zh-Hans, native Electron EN, native Electron zh-Hans, and Web lost-response original-intent recovery. The shared journey uses TestApiClient for actor/project/squad/intake writes, fixture-only runtimes without daemon processes or credentials, exact task database identity checks, and current compiled product selectors. It verifies initial member-to-project-default assignment, real keyboard/search selection of an offline agent, Escape focus restoration, scheduling dates and note persistence, plain acceptance without queue rows, offline first default without silent second choice, explicit second squad submission, synchronized button lock, exact queue target/task identity, and original-action replay remaining one execution. Captures normal and 320px Web plus 680px actual Electron window content, including overflow and footer reachability. Existing project-p1-desktop fixture asserts zero daemon starts.

The lost-response test forwards the first action to the real API, aborts only its browser response, then requires frozen request replay and the same single durable history action/task. No fake success receipt is used.

The Go extension first retains existing context-change refusal assertions, then restores the original context and requires recovery to create exactly the first task; another original-action replay must preserve its identity and count.

Static verification executed:
- pnpm exec playwright test e2e/triage-quick-confirm.spec.ts e2e/triage-quick-confirm-desktop.spec.ts --list — 5 tests discovered, exit 0 (d6-test-inventory.log).
- pnpm exec tsc --noEmit --module esnext --moduleResolution bundler --target ES2022 --skipLibCheck --esModuleInterop --types node e2e/triage-quick-confirm.spec.ts e2e/triage-quick-confirm-desktop.spec.ts — exit 0.
- gofmt -w server/internal/handler/triage_test.go — completed; narrow diff retained.

Not run by this lane: product browser/native tests or Go DB tests. Root owns isolated service startup/build and actual execution. Required environment includes TASK_DATABASE_NAME matching DATABASE_URL and NEXT_PUBLIC_API_URL loopback. Browser command is the same without --list. Go command must use task-owned isolated DB and Agent CLI guard with -run 'TestTriageExecutionFailureKeepsAcceptanceAndContext|TestTriageAcceptExecuteRetryAfterTerminalTask|TestTriageAcceptDoesNotExecuteOrInheritProjectSquad' after checking exact existing names.

## First native-run fixture corrections

Root-run evidence e2e-native-first.log: EN exceeded the default 60s during native fixture setup, before the body-level test.setTimeout could run. Set the 180s timeout at suite declaration so setup is included. ZH completed the first default/keyboard/offline acceptance path and both 680px captures, then failed trying to click a collapsed sidebar link for the second item. The failure-state attachment already showed the Triage queue with the newly created second item. The second open now reloads the already-selected Triage route and selects the queue row directly, preserving actual 680px UI behavior. No product change or assertion removal. Focused E2E tsc and --list passed after correction; runtime rerun remains root-owned.

## Native execution completed

Executed `bash /tmp/multica-triage-env.sh run pnpm exec playwright test e2e/triage-quick-confirm-desktop.spec.ts --workers=1 --retries=0 --output=.trellis/tasks/12-06-triage-quick-confirm/research/playwright-native-pass2` against root's current built Desktop and isolated API. Exit 0: **2 passed**, EN + zh-Hans, 35.9s, no skips/retries. Log e2e-native-pass2.log and screenshots/receipts in playwright-native-pass2. Both journeys asserted exact queue counts/targets, same action retry identity, offline zero-dispatch acceptance, focus/keyboard, 680px overflow and action reachability; shared native fixture asserted zero daemon starts.

Prior failing evidence is retained: e2e-native-final.log showed the pending primary button changed its name, so the second simulated click incorrectly re-resolved its old accessible name. The fixture now captures that actual button before submission, verifies its native disabled property, then attempts the duplicate click. e2e-native-pass.log showed EN capture briefly matched the closing picker portal as a second dialog; screenshots now target the named action dialog. That run's zh-Hans journey passed. No product changes were needed for these corrections.
