# T3：Web/Desktop 联合验收与交付：执行清单

本版最终规划已获用户明确实施授权；满足前置后按序 `task.py start` 本子任务。父计划：`../12-05-collaboration-participants-a/implement.md`。

## Prerequisite

T1 与 T2 已完成并形成稳定集成候选；可提前只读准备环境和用例。

## Steps

- [x] 按父研究文档确认服务来源、production Web、password/native 真实环境门禁；不猜端口或默认数据库。
- [x] 在既有 helper 上更新人员入口和行菜单 selector，运行所有受影响消费者。
- [x] 采集真实应用布局、交接、焦点、触控与原生点击证据，不拿概念稿代替。
- [x] 执行最终静态检查与相关测试；按需回归 canonical Core/Go 契约而非复制规则。
- [x] 逐条勾对父 AC，记录 PASS/FAIL/SKIP/NOT-RUN 与限制，更新规范并交主会话审核。

## Checks

以下命令为后续计划，本轮未执行产品测试。

```bash
pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts
pnpm --filter @multica/views lint
pnpm --filter @multica/views typecheck
git diff --check
```

E2E 的精确命令和 prerequisite 以父 research/verification-plan.md 为准；不得把跳过的 password/native 用例计为通过。缺少必需验收证据时任务保持未完成。

## Completion

提供文件清单、需求映射、实际检查证据和剩余限制。主会话负责审核、规范、提交和归档；当前不得把清单标为完成。
