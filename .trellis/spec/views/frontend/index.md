# Frontend Development Guidelines

> Best practices for frontend development in this project.

---

## Overview

This directory contains guidelines for frontend development. Fill in each file with your project's specific conventions.

---

## Guidelines Index

Current collaboration contract: [human delivery and permanent shared execution retirement](../../server/collaboration-human-delivery.md). Older execution specs document retained history only.

| Guide | Description | Status |
|-------|-------------|--------|
| [Directory Structure](./directory-structure.md) | Module organization and file layout | To fill |
| [Component Guidelines](./component-guidelines.md) | Component patterns, props, composition | Active |
| [Collaboration conversion](./collaboration-conversion.md) | Split dispatch dialog, authorized task summary, material disclosure and explicit consent | Active |
| [Settings Recovery](./settings-recovery.md) | Query access loss, awaited saves, token secrecy, settings accessibility and native verification | Active |
| [Collaboration records and children](../../server/collaboration-records.md) | Source/account child and run views, notification links, repeated focus and native evidence | Current R51/R52 increment |
| [Collaboration trigger previews](../../server/collaboration-preview-wakeup.md) | Historical grouping protocol and retained human preview compatibility | AI preview UI retired; human comments send once |
| [Collaboration Workbench](../../core/frontend/collaboration-workbench.md) | Shared account views, scoped human creation/files and original-intent recovery | Human workflow; v1 write contract required |
| [Collaboration Detail](./collaboration-detail.md) | Facts-first result/decision, role action, one-action comments, auxiliary recovery and anchors | Shared production Web/Electron human journey verified |
| [Collaboration Activity](./collaboration-activity.md) | Compact event timeline, loaded filters/order, calendar identity, historical facts and independent information history | Shared Web/Desktop presentation |
| [Collaboration Notifications](../../core/frontend/collaboration-notifications.md) | Shared account page, exact notification targets, processing/focus and retained history mementos | Active |
| [Collaboration Welcome](./collaboration-welcome.md) | Confirmed empty views, account-safe inline guide, passive examples and stable notification focus | Active |
| [Collaboration Source Picker](./collaboration-source-picker.md) | Click-open recent parents, visible search/retry, selected UUID and protected Query recovery | Active |
| [Collaboration Creation Interaction](./collaboration-creation.md) | Scoped completion, recipient identity/ARIA, painted focus, visible feedback/actions and debounced parents | Active |
| [Collaboration knowledge](./collaboration-knowledge.md) | Shared automatic status/policy, human/system audit, exact review, target panels and outcome recovery | Shared Web/Desktop contract; scoped evidence separate |
| [Add a computer](./connect-remote-computer.md) | Per-system installers, safe commands, inventory baselines and factual connection states | Active |
| [Runtime Welcome](./runtime-welcome.md) | Successful-empty inventory, retained machine/profile states, configured download/help and manual connection examples | Active |
| [Workspace Naming](./workspace-naming.md) | Series catalog, personal preference and manual URL/prefix ownership | Active |
| [Automation Template Discovery](./automation-template-discovery.md) | Empty-state routing, template semantics and two-step gallery restoration | Active |
| [Agent Discovery](./agent-discovery.md) | Squad complete-membership contract, role provenance from template_key, template/member separation, preference & scope composition | Active |
| [Issue Description Assist](./issue-description-assist.md) | Text-only AI suggestions, editor snapshots, protected Markdown and cancellation | Active |
| [Quick-create Actor Picker](./quick-create-actor-picker.md) | Local favorites/recent actors, scoped hydration, full-description search and nested-picker focus | Active |
| [Issue Mention Picker](./issue-mention-picker.md) | Explicit comment/reply discovery, complete local filtering, scope-aware candidates and editor-preserving controls | Active |
| [Hook Guidelines](./hook-guidelines.md) | Custom hooks, data fetching patterns | To fill |
| [State Management](./state-management.md) | Core StoreApi injection through navigation plumbing; local/server state boundaries | Active contracts; general guide pending |
| [Global scope navigation](../../core/frontend/global-scope-navigation.md) | Unified sidebar, scoped creation, account feedback, restored collaboration state and direct-link focus | Active |
| [Quality Guidelines](./quality-guidelines.md) | Code standards, forbidden patterns | Active |
| [Batch issue outcomes](../../core/frontend/issue-batch-outcomes.md) | Shared batch adapters and truthful partial/zero-result feedback | Client contract implemented; backend acceptance separate |
| [Personal Inbox snooze](../../server/inbox-snooze.md) | Shared picker/views, authoritative selection, exact time, safe errors and touch controls | Shared contract; evidence in task |
| [Desktop Core Interaction](./desktop-core-accessibility.md) | Hidden-chat focus/portals, collection recovery/selection, detail tabs, shell motion and bounded Gantt | Active |
| [Core UI State Contracts](./core-ui-state-contracts.md) | Retained sidebar portals, picker/editor semantics, squad drafts and protected recovery | Active |
| [Triage History](./triage-history.md) | Date-grouped event identity, snapshot reuse, applied filters and truthful empty-page recovery | Active |
| [Triage Quick Confirmation](./triage-quick-confirm.md) | Executor defaults, assignment versus readiness, frozen acceptance intents and original-action recovery | Active |
| [Triage Welcome](./triage-welcome.md) | Confirmed first-use gate, invalidated history probes, intake entry and everyday empty-queue focus | Active |
| [Project Welcome](./project-welcome.md) | Successful-empty directory, individual-agent/squad introduction, passive registration example and existing create/docs actions | Active |
| [Pending-task Creation](./triage-create-form.md) | Candidate fields, accessible names, validation, upload/retry preservation and scoped form IDs | Active |
| [Triage Duplicate Picker](./triage-duplicate-picker.md) | Focus-open formal task candidates, complete pagination, scoped references and keyboard/retry behavior | Active |
| [Type Safety](./type-safety.md) | Type patterns, validation | To fill |
| [Built-in Skill Localization](./builtin-skill-localization.md) | Display identity, bilingual search, and raw instruction preservation | Active |
| [Skill Presentation](./skill-presentation.md) | Category / icon in `config.presentation`, workspace labels, parity and rollout rules, batch label management | Active |
| [Skill Template Discovery](./skill-market-discovery.md) | Workspace/template separation, catalog entry, source filtering, copy navigation and focus | Active |
| [Skills Welcome](./skill-welcome.md) | Successful-empty directory, five real creation methods, manual examples, focus and Web/Desktop acceptance | Active |
| [Capability Market](./capability-market.md) | Shared MCP/Skills discovery routes, retained type panels, resource-management boundaries and multi-platform navigation | Active |
| [MCP Market](./mcp-market.md) | Trusted recipes, workspace instances, explicit assignment, agent-context reuse and failure recovery | Active |
| [Iteration Operations](../../core/frontend/iteration-operations.md) | Progress/scope presentation, complete activity, frozen facts, preview identity, recovery and desktop routes | Active |
| [Iteration Task List](./iteration-task-list.md) | Compact toolbar, phase-gated scope, visible conditions/reset, and historical task-row semantics | Active |
| [Project acceptance recovery](./project-acceptance-recovery.md) | Replaced detail queries, explicit description review, read retry and protected draft cleanup | Active |

---

Project execution defaults: see [the shared contract](../../server/project-execution-squad.md).

## How to Fill These Guidelines

For each guideline file:

1. Document your project's **actual conventions** (not ideals)
2. Include **code examples** from your codebase
3. List **forbidden patterns** and why
4. Add **common mistakes** your team has made

The goal is to help AI assistants and new team members understand how YOUR project works.

---

**Language**: All documentation should be written in **English**.
