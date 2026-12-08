# 维护、兼容与回滚

本任务只交付源码和验证记录，不部署生产、不发布 CLI 或 Desktop 安装包。

## 发布顺序

1. 先应用 908 additive migration，再更新服务端。新增列 nullable，不回填历史，不新增索引或外键。
2. 更新共享 Web/Desktop 消费端。新增字段独立解析；旧服务端 404 只保留原页面已有信息，不改用更宽权限入口读取。
3. 更新 daemon。旧服务端原 fail decoder 忽略可选新字段；旧 daemon 上报仍进入原终态链。

服务端必须与新增列一起上线；回滚服务端/daemon/UI 时保留 JSONB 列。908 down 仅用于受控测试或明确允许丢弃诊断的维护，不是生产常规回滚步骤。

## 诊断读取

`GET /api/tasks/{taskId}/failure-diagnostic` 返回当前来源授权后的 task 封套和可空 diagnostic。该接口及任务消息读取共用来源权限检查。列表只投影无内容摘要，批量按当前工作空间、成员、智能体及来源权限过滤。私有知识执行不展示自由文本、模型或本地路径。

旧记录没有快照时不读取当前模型配置补全。未知协议版本/畸形可选字段只丢弃诊断，不能丢弃宿主任务或消息。业务 `quick_create_failed` 即使 CLI completed 且 diagnostic=null，仍保留失败正文和原输入；`quick_create_unconfirmed` 不套用确定失败提示。

## 已验证的工具形状

默认验证全部使用合成协议与临时 fake CLI，没有真实账号或模型推理。

| 工具 | 首批识别依据 | 降级 |
| --- | --- | --- |
| Claude Code | result.is_error、terminal_reason/subtype、result/model | 未知字段保留通用原因；usage 模型不作为失败模型 |
| Codex | initialize/thread-start、最终 turn.error.code/message；willRetry 不计终态 | 未知 code 保留安全原文；早期错误不覆盖最终诊断 |
| OpenCode | error.name/data 的白名单；新会话 export info/messages 与唯一当前输入匹配 | resume、自定义参数、缺字段、冲突或不匹配均不推断历史模型 |
| 其他工具 | daemon 已知执行工具与启动模型、明确错误文字 | unknown 是正常结果，裸 404 不证明模型不可用 |

OpenCode 补充诊断最多 `export <session>`、`models <provider>` 两次，同执行文件、prefix、环境和 cwd。工作预算 4 秒、清理余量 1 秒，每次合并输出上限 256 KiB。空目录、超时、输出过大、与目标 provider 不一致都不能确认缺失。只有明确匹配的 provider 拒绝可升级为已确认原因。

规划时记录过本机 OpenCode 1.19.5 的 export 形状；本次实现没有重新运行该用户 CLI。因此这里声明的是协议 fixture 兼容性，不是对所有 CLI 版本或真实提供商的兼容承诺。

## 可撤回范围及剩余边界

- 可独立回滚 `supplementFailureDiagnostic` 调用及实现，保留结构化事件解析、通用提示和快照读取；无需改动旧 error/retry/resume 逻辑。
- 超时、超量、取消及后代进程 fixture 已检查回收。若操作系统仍无法确认进程组退出，返回 inconclusive，停止后续探测并保留无内容故障日志；现有普通执行框架没有持久进程监管交接接口，此极端路径不声称已完成回收。
- Windows 原生进程生命周期、真实 CLI/账号和生产部署未验证。
- Electron 验证运行真实 preload/renderer/router，但使用隔离 Main fixture 禁止启动用户 daemon；不等于安装包或生产 Main 验收。
- 批量摘要对 collaboration 来源保守省略；其专属授权 reader 与历史内容继续受原规则保护。
- 实际 UI 图册复核发现：聊天取消正文已中性化且无新诊断操作，但左侧会话列表仍沿用既有“发送失败”标签；此列表提示统一未包含在本次改动。
- 诊断不承担自动修复。模型修改只是跳转现有智能体详情，是否编辑仍由当前权限决定。

最终检查结果见 [验证记录](./verification.md) 与 [进度](./progress.md)。
