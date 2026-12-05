# T3：Web/Desktop 联合验收与交付：设计边界

完整技术设计唯一来源：`../12-05-collaboration-participants-a/design.md`，必须先读。本文件仅明确本切片责任，不复制第二套架构。

## Owned files / responsibility

- `e2e/fixtures/collaboration-business-scenarios.ts、collaboration-human-workflow.ts（按需）`
- `e2e/collaboration-business-scenarios.spec.ts、collaboration-drawer-pointer.spec.ts`
- `e2e/collaboration-account-desktop.spec.ts、collaboration-workbench-web.spec.ts（受影响用例）`
- `.trellis/spec/views/frontend/collaboration-detail.md（实现通过后更新）`
- `任务 research/verification-evidence.md、最终 UI 截图及交付报告`

## Invariants

全部 AC-01～AC-17 的集成证明；重点 PA-12、权限/恢复/焦点以及浏览器和原生证据边界。

保留唯一工作流所有者、按需读取、冻结请求观察和服务端授权。新增界面不得覆盖父设计的数据/焦点/权限规则。研究依据在父任务 `research/ui-integration.md`、`research/verification-plan.md`。

## Coordination and rollback

E2E 的精确命令和 prerequisite 以父 research/verification-plan.md 为准；不得把跳过的 password/native 用例计为通过。缺少必需验收证据时任务保持未完成。

本切片按可审查提交边界回退，不撤回其他子任务已经正确的改动，不全仓 reset/clean。涉及状态归属与其测试必须成组回退。
