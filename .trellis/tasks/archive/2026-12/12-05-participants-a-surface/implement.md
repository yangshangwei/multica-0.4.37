# T2：页头入口与响应式人员浮层：执行清单

本版最终规划已获用户明确实施授权；满足前置后按序 `task.py start` 本子任务。父计划：`../12-05-collaboration-participants-a/implement.md`。

## Prerequisite

T1 的语义与文案变更已通过检查；父任务规划已获后续实现批准。

## Steps

- [x] 按父计划 W2 先锁住原有行为和组合边界，再接入 renderHeader/onInvite/onRemove。
- [x] 按 W3 使用既有 primitives 实现单份 roster 与数据状态；不制造提前人数请求。
- [x] 按 W4 将确认/恢复留在 Workflow，并实现关闭后交接、稳定焦点和断点策略。
- [x] 更新 detail 的 Workflow mock，确保页头不因 mock 丢失。
- [x] 完成 focused tests/lint/typecheck，产出候选供 T3 集成验收。

## Checks

以下命令为后续计划，本轮未执行产品测试。

```bash
pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts
pnpm --filter @multica/core exec vitest run collaboration/participant.test.ts collaboration/participant-schema.test.ts
pnpm --filter @multica/views lint
pnpm --filter @multica/views typecheck
pnpm --filter @multica/web typecheck
pnpm --filter @multica/desktop typecheck
```

产品代码以 T2 为单一写入负责人；完成后再把 E2E helpers 写入责任交 T3。若必须改 Core/Server 协议或通用原语，先说明必要性并复审父设计。

## Completion

提供文件清单、需求映射、实际检查证据和剩余限制。主会话负责审核、规范、提交和归档；当前不得把清单标为完成。
