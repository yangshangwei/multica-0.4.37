# T2：页头入口与响应式人员浮层：设计边界

完整技术设计唯一来源：`../12-05-collaboration-participants-a/design.md`，必须先读。本文件仅明确本切片责任，不复制第二套架构。

## Owned files / responsibility

- `packages/views/collaboration/participants.tsx`
- `packages/views/collaboration/workflow.tsx`
- `packages/views/collaboration/collaboration-detail.tsx`
- `上述组件测试、source-bridge.test.tsx、中英文新增交互文案`
- `可选 participants.test.tsx：只覆盖新增名单交互，避免重复 Core 矩阵`

## Invariants

PA-01～PA-04、PA-06～PA-11，接入 PA-05；AC-01～AC-15 和 AC-17 的组件证明。

保留唯一工作流所有者、按需读取、冻结请求观察和服务端授权。新增界面不得覆盖父设计的数据/焦点/权限规则。研究依据在父任务 `research/ui-integration.md`、`research/verification-plan.md`。

## Coordination and rollback

产品代码以 T2 为单一写入负责人；完成后再把 E2E helpers 写入责任交 T3。若必须改 Core/Server 协议或通用原语，先说明必要性并复审父设计。

本切片按可审查提交边界回退，不撤回其他子任务已经正确的改动，不全仓 reset/clean。涉及状态归属与其测试必须成组回退。

## Verified implementation-boundary correction

Independent check found that existing `recoverCollaborationAction` automatically retries the original write after a missing receipt. To satisfy the already-approved GET-only removal acceptance, T2 additionally owns a remove-only guard in `packages/core/collaboration/action.ts` and canonical regression tests. Other action retries, server protocol, authorization, and request identity are unchanged. Root reviewed this necessity on 2026-12-05; it is an implementation correction, not a product-scope change.
