# 方案 A 提交计划

代码、测试及验收已完成；用户已确认此清单并完成两项工作提交。仅本任务文件，保留无关改动，不推送远端。

## 1. feat(collaboration): make personal development creation choices trustworthy

- `packages/core/api/client.ts`
- `packages/core/api/schemas.ts`
- `packages/core/api/personal-work.test.ts`
- `packages/core/api/issue-statuses.test.ts`
- `packages/core/issue-statuses/queries.ts`
- `packages/core/issue-statuses/queries.test.ts`
- `packages/core/workspace/queries.ts`
- `packages/core/workspace/queries.test.ts`
- `packages/views/collaboration/personal-work-issue.tsx`
- `packages/views/collaboration/personal-work-issue.test.tsx`
- `packages/views/collaboration/personal-work-workspace-picker.tsx`
- `packages/views/collaboration/personal-work-workspace-picker.test.tsx`
- `packages/views/modals/quick-create-actor-picker.tsx`
- `packages/views/issues/components/pickers/status-picker.tsx`
- `packages/views/issues/components/pickers/status-picker.test.tsx`
- `packages/views/locales/en/collaboration.json`
- `packages/views/locales/zh-Hans/collaboration.json`
- `e2e/collaboration-personal-work.spec.ts`
- `e2e/collaboration-personal-work-compat.spec.ts`
- `.trellis/spec/server/collaboration-personal-work.md`
- `docs/plans/2026-12-06-personal-work-creation-a-design.md`
- `docs/plans/2026-12-06-personal-work-creation-a-implementation.md`
- `docs/plans/2026-12-06-personal-work-creation-a-prd.md`

## 2. fix(ui): keep maximized popups inside the viewport after CSS optimization

- `packages/ui/styles/base.css`
- `scripts/popup-maximize-css.test.mjs`
- `.trellis/spec/ui/frontend/index.md`
- `.trellis/spec/ui/frontend/popup-sizing.md`

## 收尾记录

之后记录需求、设计、实施、验收及审查报告，归档本 Trellis 任务，更新本次会话日志。原始基线备份与运行输出留在本地，不把大量历史产物纳入提交。当前任务在 main 继续已有工作，归档时记录实际提交并保留该事实。

## 排除范围

并行分拣台任务已提交；其他历史 task/archive、artifacts、output、outputs、work 中的已有修改不纳入。`client.ts` 的剩余差异现已仅包含方案 A，不包含 listRuntimes 修改。

## 已执行工作提交

- feature: `f2b9069661222322406c433e5ae3ed0cb8c6f87a`
- popup: `d76bfadd690937d3b9f8a6e4d51c0d76b8a1901e`
