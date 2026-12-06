# Implementation plan

Approval: selected design A and explicit user instruction to develop, reaffirmed with task-creation/development approval on 2026-12-06. This records that approved direction without introducing new product decisions.

- [x] Inspect current component, schemas, picker, specs and existing tests.
- [x] Baseline: conversion form suite passed 14/14.
- [x] Implement split layout, authorized task summary, optional field disclosure, compact empty materials and status copy in shared Views.
- [x] Add focused regression coverage for disclosure, material completeness while collapsed, and privacy/confirmation where affected.
- [x] Run focused Views tests, locale parity, lint and Views typecheck.
- [x] Render the actual component with compiled CSS in a local isolated fixture; check wide/narrow, both locales, long content, preparation/confirmation and retained hidden portal behavior.
- [x] Independent Trellis check; fix only verified scope issues and rerun affected checks.
- [x] Update the relevant frontend contract, retain evidence, commit only owned files and record/archive this task without touching unrelated deletions.

Owned product files: conversion-form.tsx, conversion-form.test.tsx, locales/en/collaboration.json, locales/zh-Hans/collaboration.json. Expand to a private adjacent helper only if necessary. Browser evidence and temporary harness remain under task research or ignored artifacts. Shared backend/core semantics must not be changed.
