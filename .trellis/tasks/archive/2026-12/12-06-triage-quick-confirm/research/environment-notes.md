# Environment preparation

Original registry startup failed on checkout_source_id: git diff exceeded its 32 MiB execFileSync buffer because of pre-existing deleted historical artifacts. No services had started; private database migrations completed. The task-only /tmp/multica-triage-source-id.cjs preserves the exact hash inputs and order but streams git diff bytes into SHA256. No product/tooling source or unrelated files changed.

## Product build identity

The last successful compile was refused because three unrelated test files changed during compilation (recorded by /tmp/multica-triage-prebuild2.json). Subsequent task-owned builds use /tmp/multica-triage-product-source-id.cjs: hashes HEAD and complete binary diff of apps/packages/server/scripts plus package/lock/workspace/turbo configuration; normalizes Next generated route type line; includes untracked production sources; excludes only *.test.*, *.spec.*, *_test.go and Trellis evidence metadata. Production inputs still must match before/after build. This changes only the task runner, not repository tooling. No changed production input is accepted across a build.
