# T2：页头入口与响应式人员浮层

## Goal

交付父任务方案 A 的本切片；父任务最终规划已于 2026-12-05 获用户明确实施批准。完整产品需求以 `../12-05-collaboration-participants-a/prd.md` 为准。

## Dependency

T1 的语义与文案变更已通过检查；父任务规划已获后续实现批准。

## Coverage

PA-01～PA-04、PA-06～PA-11，接入 PA-05；AC-01～AC-15 和 AC-17 的组件证明。

## Requirements and acceptance

- [x] 完整详情在当前处理人旁提供唯一入口；原工作流展开区移除。
- [x] 桌面 Popover、窄屏底部 Sheet 共用一份名单和 Query；按需加载及真实人数摘要。
- [x] 添加复用原 WorkflowForm；移除确认归 Workflow，只有一个 mutation、锁和原请求恢复所有者。
- [x] 保证冻结 revision、已发请求防重、局部进度/错误/unknown 恢复与服务端确认后更新。
- [x] 跨断点、长名单、账号不可用、主题、焦点、失权和隐藏标签均遵守父任务验收。
- [x] 来源快捷操作弹窗保留已有能力和紧凑位置，不能因本次组合重排失去 busy/dismiss 恢复。

## Scope boundary

只修改本切片必要内容，沿用父任务 Out of scope。开始前必须阅读父任务 `design.md`、`implement.md` 和关联研究。本任务不扩大后端协议、角色体系或应用范围。

## Handoff

产品代码以 T2 为单一写入负责人；完成后再把 E2E helpers 写入责任交 T3。若必须改 Core/Server 协议或通用原语，先说明必要性并复审父设计。
