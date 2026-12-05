# T1：业务语义与文案校正：设计边界

完整技术设计唯一来源：`../12-05-collaboration-participants-a/design.md`，必须先读。本文件仅明确本切片责任，不复制第二套架构。

## Owned files / responsibility

- `packages/views/locales/en/collaboration.json`
- `packages/views/locales/zh-Hans/collaboration.json`
- `packages/views/collaboration/participants.tsx（仅语义相关内容）`
- `packages/views/collaboration/workflow.test.tsx、locales/parity.test.ts（必要的语义回归）`

## Invariants

PA-05、PA-07 文案部分、PA-12 双语部分；AC-05、AC-09、AC-16 的文案证明。

保留唯一工作流所有者、按需读取、冻结请求观察和服务端授权。新增界面不得覆盖父设计的数据/焦点/权限规则。研究依据在父任务 `research/ui-integration.md`、`research/verification-plan.md`。

## Coordination and rollback

T1 可独立交付并保留正确文案。之后把 participants/locale/test 写入权移交 T2，禁止重叠修改。

本切片按可审查提交边界回退，不撤回其他子任务已经正确的改动，不全仓 reset/clean。涉及状态归属与其测试必须成组回退。
