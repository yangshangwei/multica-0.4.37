# T1：业务语义与文案校正：执行清单

本版最终规划已获用户明确实施授权；满足前置后按序 `task.py start` 本子任务。父计划：`../12-05-collaboration-participants-a/implement.md`。

## Prerequisite

无；用户批准父任务最终规划后可启动。

## Steps

- [x] 对照当前 human-delivery 契约与服务端 depart 行为，记录文案依据。
- [x] 先补明确识别错误说明和来源成员投影的回归，再修改文案及摘要标签。
- [x] 查找 locale key 引用，避免删除仍被其他表面消费的 key。
- [x] 执行相关 Views/locale 检查，交付 T2；不改页面结构。

## Checks

以下命令为后续计划，本轮未执行产品测试。

```bash
pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx locales/parity.test.ts
pnpm --filter @multica/views typecheck
```

T1 可独立交付并保留正确文案。之后把 participants/locale/test 写入权移交 T2，禁止重叠修改。

## Completion

提供文件清单、需求映射、实际检查证据和剩余限制。主会话负责审核、规范、提交和归档；当前不得把清单标为完成。
