# 修改文件

以下仅列本任务文件；`docs/research/` 未改动。本清单随源码一起提交；`.trellis/` 为本地忽略的规范，不随 Git 推送，持久化合同已保存在本目录。

共享展示规则集中在 core/task-failure，UI集中在 views/common/task-failure；复用现有脱敏、权限、transcript、Query与导航机制，无新增依赖。sqlc返回列形状变化带来生成文件更新。


## 协议与运行时

- [server/pkg/agent/agent.go](../../../server/pkg/agent/agent.go)
- [server/pkg/agent/claude.go](../../../server/pkg/agent/claude.go)
- [server/pkg/agent/codex.go](../../../server/pkg/agent/codex.go)
- [server/pkg/agent/failure_diagnostic_test.go](../../../server/pkg/agent/failure_diagnostic_test.go)
- [server/pkg/agent/opencode.go](../../../server/pkg/agent/opencode.go)
- [server/pkg/agent/opencode_diagnostic.go](../../../server/pkg/agent/opencode_diagnostic.go)
- [server/pkg/agent/opencode_diagnostic_unix_test.go](../../../server/pkg/agent/opencode_diagnostic_unix_test.go)

## 诊断协议与归一化

- [server/pkg/db/generated/admin_operation.sql.go](../../../server/pkg/db/generated/admin_operation.sql.go)
- [server/pkg/db/generated/agent.sql.go](../../../server/pkg/db/generated/agent.sql.go)
- [server/pkg/db/generated/autopilot.sql.go](../../../server/pkg/db/generated/autopilot.sql.go)
- [server/pkg/db/generated/chat.sql.go](../../../server/pkg/db/generated/chat.sql.go)
- [server/pkg/db/generated/lifecycle.sql.go](../../../server/pkg/db/generated/lifecycle.sql.go)
- [server/pkg/db/generated/managed_admission.sql.go](../../../server/pkg/db/generated/managed_admission.sql.go)
- [server/pkg/db/generated/managed_runtime.sql.go](../../../server/pkg/db/generated/managed_runtime.sql.go)
- [server/pkg/db/generated/models.go](../../../server/pkg/db/generated/models.go)
- [server/pkg/db/generated/project_update.sql.go](../../../server/pkg/db/generated/project_update.sql.go)
- [server/pkg/db/generated/runtime.sql.go](../../../server/pkg/db/generated/runtime.sql.go)
- [server/pkg/db/generated/task_diagnostic.sql.go](../../../server/pkg/db/generated/task_diagnostic.sql.go)
- [server/pkg/db/generated/task_knowledge.sql.go](../../../server/pkg/db/generated/task_knowledge.sql.go)
- [server/pkg/db/queries/agent.sql](../../../server/pkg/db/queries/agent.sql)
- [server/pkg/db/queries/task_diagnostic.sql](../../../server/pkg/db/queries/task_diagnostic.sql)
- [server/pkg/protocol/failure_diagnostic.go](../../../server/pkg/protocol/failure_diagnostic.go)
- [server/pkg/taskfailure/diagnostic.go](../../../server/pkg/taskfailure/diagnostic.go)
- [server/pkg/taskfailure/diagnostic_test.go](../../../server/pkg/taskfailure/diagnostic_test.go)

## Daemon

- [server/internal/daemon/client.go](../../../server/internal/daemon/client.go)
- [server/internal/daemon/daemon.go](../../../server/internal/daemon/daemon.go)
- [server/internal/daemon/failure_diagnostic_journey_test.go](../../../server/internal/daemon/failure_diagnostic_journey_test.go)
- [server/internal/daemon/failure_diagnostic_test.go](../../../server/internal/daemon/failure_diagnostic_test.go)
- [server/internal/daemon/types.go](../../../server/internal/daemon/types.go)

## 服务与读取权限

- [server/internal/handler/agent.go](../../../server/internal/handler/agent.go)
- [server/internal/handler/chat.go](../../../server/internal/handler/chat.go)
- [server/internal/handler/collaboration_conversion_journey_test.go](../../../server/internal/handler/collaboration_conversion_journey_test.go)
- [server/internal/handler/daemon.go](../../../server/internal/handler/daemon.go)
- [server/internal/handler/daemon_task_lookup_test.go](../../../server/internal/handler/daemon_task_lookup_test.go)
- [server/internal/handler/inbox.go](../../../server/internal/handler/inbox.go)
- [server/internal/handler/inbox_snooze.go](../../../server/internal/handler/inbox_snooze.go)
- [server/internal/handler/task_diagnostic.go](../../../server/internal/handler/task_diagnostic.go)
- [server/internal/handler/task_diagnostic_test.go](../../../server/internal/handler/task_diagnostic_test.go)
- [server/internal/service/task.go](../../../server/internal/service/task.go)
- [server/internal/service/task_cancellation.go](../../../server/internal/service/task_cancellation.go)
- [server/internal/service/task_failure_snapshot_test.go](../../../server/internal/service/task_failure_snapshot_test.go)

## 路由与广播

- [server/cmd/server/issue_updated_projection_test.go](../../../server/cmd/server/issue_updated_projection_test.go)
- [server/cmd/server/listeners.go](../../../server/cmd/server/listeners.go)
- [server/cmd/server/router.go](../../../server/cmd/server/router.go)

## 迁移

- [server/migrations/908_agent_failure_diagnostic.down.sql](../../../server/migrations/908_agent_failure_diagnostic.down.sql)
- [server/migrations/908_agent_failure_diagnostic.up.sql](../../../server/migrations/908_agent_failure_diagnostic.up.sql)

## Core

- [packages/core/api/client.ts](../../../packages/core/api/client.ts)
- [packages/core/api/schemas.ts](../../../packages/core/api/schemas.ts)
- [packages/core/package.json](../../../packages/core/package.json)
- [packages/core/realtime/use-realtime-sync.ts](../../../packages/core/realtime/use-realtime-sync.ts)
- [packages/core/task-failure/client.test.ts](../../../packages/core/task-failure/client.test.ts)
- [packages/core/task-failure/diagnostic.test.ts](../../../packages/core/task-failure/diagnostic.test.ts)
- [packages/core/task-failure/index.ts](../../../packages/core/task-failure/index.ts)
- [packages/core/task-failure/presentation.ts](../../../packages/core/task-failure/presentation.ts)
- [packages/core/task-failure/queries.test.ts](../../../packages/core/task-failure/queries.test.ts)
- [packages/core/task-failure/queries.ts](../../../packages/core/task-failure/queries.ts)
- [packages/core/task-failure/schema.ts](../../../packages/core/task-failure/schema.ts)
- [packages/core/task-failure/types.ts](../../../packages/core/task-failure/types.ts)
- [packages/core/types/agent.ts](../../../packages/core/types/agent.ts)
- [packages/core/types/chat.ts](../../../packages/core/types/chat.ts)
- [packages/core/types/inbox.ts](../../../packages/core/types/inbox.ts)

## Views

- [packages/views/agents/components/tabs/activity-tab.tsx](../../../packages/views/agents/components/tabs/activity-tab.tsx)
- [packages/views/chat/components/chat-message-list.test.tsx](../../../packages/views/chat/components/chat-message-list.test.tsx)
- [packages/views/chat/components/chat-message-list.tsx](../../../packages/views/chat/components/chat-message-list.tsx)
- [packages/views/common/task-failure/agent-action.test.tsx](../../../packages/views/common/task-failure/agent-action.test.tsx)
- [packages/views/common/task-failure/failure-details.test.tsx](../../../packages/views/common/task-failure/failure-details.test.tsx)
- [packages/views/common/task-failure/failure-details.tsx](../../../packages/views/common/task-failure/failure-details.tsx)
- [packages/views/common/task-failure/failure-summary.tsx](../../../packages/views/common/task-failure/failure-summary.tsx)
- [packages/views/common/task-failure/index.ts](../../../packages/views/common/task-failure/index.ts)
- [packages/views/common/task-transcript/agent-transcript-dialog.tsx](../../../packages/views/common/task-transcript/agent-transcript-dialog.tsx)
- [packages/views/common/task-transcript/transcript-button.test.tsx](../../../packages/views/common/task-transcript/transcript-button.test.tsx)
- [packages/views/common/task-transcript/transcript-button.tsx](../../../packages/views/common/task-transcript/transcript-button.tsx)
- [packages/views/inbox/components/inbox-detail-label.test.tsx](../../../packages/views/inbox/components/inbox-detail-label.test.tsx)
- [packages/views/inbox/components/inbox-detail-label.tsx](../../../packages/views/inbox/components/inbox-detail-label.tsx)
- [packages/views/inbox/components/inbox-page.test.tsx](../../../packages/views/inbox/components/inbox-page.test.tsx)
- [packages/views/inbox/components/inbox-page.tsx](../../../packages/views/inbox/components/inbox-page.tsx)
- [packages/views/issues/components/execution-log-section.tsx](../../../packages/views/issues/components/execution-log-section.tsx)
- [packages/views/locales/en/common.json](../../../packages/views/locales/en/common.json)
- [packages/views/locales/zh-Hans/common.json](../../../packages/views/locales/zh-Hans/common.json)

## 端到端

- [e2e/agent-failure-diagnostics.spec.ts](../../../e2e/agent-failure-diagnostics.spec.ts)

## 规范与记录

- [.trellis/spec/core/frontend/index.md](../../../.trellis/spec/core/frontend/index.md)
- [.trellis/spec/server/agent-failure-diagnostics.md](../../../.trellis/spec/server/agent-failure-diagnostics.md)
- [.trellis/spec/server/index.md](../../../.trellis/spec/server/index.md)
- [.trellis/spec/views/frontend/index.md](../../../.trellis/spec/views/frontend/index.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/README.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/README.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/design.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/design.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/evidence.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/evidence.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/implement.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/implement.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/prd.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/prd.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/progress.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/progress.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/rollout.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/rollout.md)
- [docs/plans/2026-12-08-agent-failure-diagnostics/screenshots/desktop-zh.png](../../../docs/plans/2026-12-08-agent-failure-diagnostics/screenshots/desktop-zh.png)
- [docs/plans/2026-12-08-agent-failure-diagnostics/screenshots/web-en.png](../../../docs/plans/2026-12-08-agent-failure-diagnostics/screenshots/web-en.png)
- [docs/plans/2026-12-08-agent-failure-diagnostics/verification.md](../../../docs/plans/2026-12-08-agent-failure-diagnostics/verification.md)
- [server/sqlc.yaml](../../../server/sqlc.yaml)
