# 现状依据与设计边界

检查日期：2026-12-08；仓库基线 `f5f728d79`。下面均为现有实现，拟新增文件在设计与研发计划中单独标注。行号是本次检查定位，后续以函数名为准。

| 编号 | 已确认事实 | 代码依据 |
| --- | --- | --- |
| E01 | 运行结果统一承载 `Error string`，没有通用诊断对象 | [agent.Result](../../../server/pkg/agent/agent.go#L208) |
| E02 | OpenCode message 优先于 name；data 只声明 message | [opencodeError.Message](../../../server/pkg/agent/opencode.go#L749) |
| E03 | Claude 读取结果、is_error、terminal_reason；已有上下文超限处理 | [Claude result](../../../server/pkg/agent/claude.go#L271)、[terminal reason](../../../server/pkg/agent/claude.go#L671) |
| E04 | Codex 读取失败 turn.error.message；willRetry 事件不覆盖终态错误 | [Codex terminal/error](../../../server/pkg/agent/codex.go#L3399) |
| E05 | daemon 当前对原错误分类，再附加少量工具提示 | [executeAndDrain failure](../../../server/internal/daemon/daemon.go#L8221) |
| E06 | 现有失败分类由自由文本产生，理由常量已被持久化并参与指标 | [Classify](../../../server/pkg/taskfailure/classify.go#L43)、[Reason](../../../server/pkg/taskfailure/failure.go#L1) |
| E07 | 错误文本和失败分类参与重试、会话恢复；改写可能改变行为 | [failTask](../../../server/internal/service/task.go#L4882)、[resume SQL](../../../server/pkg/db/queries/agent.sql#L1326) |
| E08 | /fail 请求目前传 error、failure_reason、会话等字段 | [TaskFailRequest](../../../server/internal/handler/daemon.go#L4816)、[Client.FailTask](../../../server/internal/daemon/client.go#L567) |
| E09 | 终态、重试子执行、聊天失败消息在同一事务处理；重复上报返回已有任务 | [TaskService.failTask](../../../server/internal/service/task.go#L4882)、[FailAgentTask](../../../server/pkg/db/queries/agent.sql#L1402) |
| E10 | 快速创建失败 details 是字符串值，保存 error/task_id，但无诊断快照 | [writeQuickCreateOutcomeInbox](../../../server/internal/service/task.go#L7853)、[InboxItem](../../../packages/core/types/inbox.ts#L65) |
| E11 | 工作空间 task:failed 广播明确删除 error | [projectOutbound](../../../server/cmd/server/listeners.go#L38) |
| E12 | 普通用户任务消息读取目前主要检查 workspace；不可照搬为完整诊断授权 | [ListTaskMessagesByUser](../../../server/internal/handler/daemon.go#L5304) |
| E13 | 来源权限参考：聊天 owner/public gate、非聊天私有智能体 gate；没有完整通用 task-read helper | [gatePublicChatSessionForUser](../../../server/internal/handler/chat.go#L306)、[CancelTaskByUser](../../../server/internal/handler/chat.go#L1776) |
| E14 | quick-create 无 issue 时可通过持久化 context 解析 workspace | [ResolveTaskWorkspaceIDChecked](../../../server/internal/service/task.go#L7231) |
| E15 | 私有知识执行已有原始诊断隐藏路径；新增字段必须同样处理 | [Codex private result](../../../server/pkg/agent/codex.go#L1437)、[server failure logging](../../../server/internal/service/task.go#L5207)、[sqlc sensitive tags](../../../server/sqlc.yaml#L69) |
| E16 | 收件箱直接显示 body；聊天有单独失败文案；执行记录有可复用标签 | [inbox-page](../../../packages/views/inbox/components/inbox-page.tsx#L948)、[FailureBubble](../../../packages/views/chat/components/chat-message-list.tsx#L945)、[failureReasonLabel](../../../packages/views/agents/components/tabs/task-failure.ts#L68) |
| E17 | TranscriptButton 要求完整任务；读取失败可能变空 timeline | [TranscriptButton](../../../packages/views/common/task-transcript/transcript-button.tsx#L24)、[catch](../../../packages/views/common/task-transcript/transcript-button.tsx#L118) |
| E18 | Desktop daemon 日志入口读取本机 daemon stream，不是远端工具日志 | [DaemonPanel](../../../apps/desktop/src/renderer/src/components/daemon-panel.tsx#L86) |
| E19 | 模型编辑权限、路径和模型选择器已有实现；没有自动定位 model 的路由合同 | [useAgentPermissions](../../../packages/core/permissions/use-resource-permissions.ts#L31)、[paths](../../../packages/core/paths/paths.ts#L82)、[inspector](../../../packages/views/agents/components/agent-detail-inspector.tsx#L315) |
| E20 | OpenCode 目录发现会超时/失败后返回空，且使用可缓存的全局发现路径 | [discoverOpenCodeModels](../../../server/pkg/agent/models.go#L742)、[Command](../../../server/pkg/agent/launch.go#L72) |
| E21 | AgentTask/ChatMessage/Inbox schema 与类型需一起扩展，网络不可直接 cast | [AgentTask](../../../packages/core/types/agent.ts#L294)、[ChatMessage](../../../packages/core/types/chat.ts#L135)、[schemas](../../../packages/core/api/schemas.ts#L1981)、[Inbox schema](../../../packages/core/api/schemas.ts#L2891) |
| E22 | 脱敏必须在截断和跨进程之前，服务端重复处理 | [agent-output-redaction](../../../.trellis/spec/server/agent-output-redaction.md) |
| E23 | 默认测试禁止调用用户安装的真实 agent CLI；数据库测试要求独立环境 | [CLAUDE.md](../../../CLAUDE.md)、[database isolation](../../../.trellis/spec/server/database-test-isolation.md)、[test guard](../../../scripts/go-test-with-agent-cli-guard.sh) |
| E24 | 产品中文、包边界、API 兼容、模型/运行时显示命名已有规范 | [conventions](../../../apps/docs/content/docs/developers/conventions.zh.mdx)、[CLAUDE.md](../../../CLAUDE.md) |

## 已执行的诊断验证

- 用临时 Go 程序直接调用当前 `taskfailure.Classify`：泛化 `Unexpected server error...` 与 `Provider not found: anthropic` 都得到 `agent_error.unknown`；明确 `Model not found: anthropic/...` 得到模型不可用。临时程序已删除。
- 本地 OpenCode 1.19.5 的只读 `export <failed-session-id>` 返回 `info/messages`，失败会话用户消息 `info.model` 含 providerID/modelID。设计因此采用受版本/输出能力约束的导出解析，不依赖 OpenCode 私有 SQLite 文件。
- 先前同一会话内：失败 task 的输入为 `test`，切换到用户指定的可用模型后创建成功。此证据定位原问题；不等于新诊断功能已实现或完成验收。

## 两项明确的新增设计决定

1. 新完整诊断读取采用比 workspace-only 更严格的当前来源权限；接入执行记录时也要覆盖其读取授权，不能仅在按钮上隐藏。
2. `diagnostic.reason` 用于展示，复用现有原因词汇但不覆盖机器控制用的 `failure_reason`。允许“机器分类 unknown、诊断证据 missing_config”；差异在详情中可见，禁止参与调度。
