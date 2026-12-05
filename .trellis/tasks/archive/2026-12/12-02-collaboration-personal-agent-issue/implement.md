# 研发任务与验收顺序

在一个 Trellis 任务内跟踪接单到交付的完整功能。D1 确认接口与权限状态后，后端 D2 和客户端 D3 可并行。D4 接通建单，D5 接通交付与返工，D6 负责双端整体验收。D1–D5 已实现并完成定向验证；D6 的四条 Web/Electron 主流程与补充验收已通过，最终整仓检查已执行，浏览器阶段仍有未通过项。实际证据和剩余范围见 [validation.md](./validation.md)。

| 工作项 | 负责人方向 / 依赖 | 可交付成果和完成条件 |
| --- | --- | --- |
| D1 定义权限、数据与接口 | 后端 + Core / 起点 | 写出按人、业务状态、两端空间和服务器版本的矩阵，确定创建、本人查询、反查和超时恢复的请求/响应样例。用两空间对向创建、创建时被转交两个数据库用例验证锁顺序。覆盖 R1、R6、R7。 |
| D2 创建、恢复与清理关联 | Go / D1 | 增加迁移和 sqlc 查询。接通普通任务创建前的校验、事务内关系写入与提交后的派发。覆盖同人不同标签页、不同目标并发、重名确认、输入冲突、成员撤权、删除来源/目标、事务回滚及提交后丢响应。满足 R2、R3、R6、R7。 |
| D3 查询、草稿和权限状态 | Core / D1 | 增加可选能力和接口类型、带身份的查询键及失效规则，准备建单文字、交付文字、退回评论的草稿操作。单测证明老服务器降级、切换账号、返回已有草稿、重复预填和恢复未知提交均符合 R1、R4、R5、R7。 |
| D4 接单与继续开发 | 共享 Views + 平台导航 / D2、D3 | 两种协作详情入口显示同一个条件动作。复用普通任务建单字段，选择目标空间与 Agent，核对并编辑内容。真实创建成功后导航到正确任务。刷新、取消、无 Agent、积压状态和已转交分别显示真实状态。满足 R1、R2、R3、R8。 |
| D5 带回成果与退回续作 | 共享 Views / D3。与 D4 联调 | 在普通任务里选择文字或链接、预览目标受众、合并到正式结果草稿。沿用原提交/验收。退回给本人可带意见续谈，给新人时由新人建立自己的关联。发现已有交付或普通评论草稿时显示原文与待追加部分，取消保留原文，相同退回决定重复打开只预填一次。验收覆盖已有草稿、超时中的交付、自验收、普通任务已完成但协作仍待提交。满足 R4、R5、R6。 |
| D6 联调、文档与发布验收 | 跨端测试 + 文档 / D2–D5 | Web 和真实 Electron 各走跨空间接单→开发→带回成果→退回→原任务续作→重交→验收。另验四类账号、同空间、旧版本和人工路径。补中英文用户文档，记录验收结果及回滚演练。满足 R1–R8。 |

## 研发落点

- **D1、D2** 从 `server/internal/service/issue.go` 的 `IssueService.Create`、`CreateInTx`、`IssueCreateOpts`，以及 `server/internal/handler/issue.go` 的 `CreateIssue`、`prepareIssueCreationInTx` 着手。保留普通建单已有的迭代钩子、重复标题和成员检查。与 `server/internal/service/collaboration_workflow.go` 的事务权限复核对照，沿用 `server/migrations/` 和 sqlc 生成流程。
- **D3** 从 `packages/core/collaboration/presentation.ts`、`delivery-draft.ts`、`packages/core/issues/queries.ts` 及普通评论草稿存储入手。服务端权威状态进 React Query，草稿按身份隔离。打开建单或交付页面后，必须能区分「首次填写」「已提交但结果未知」和「已有关联」。
- **D4、D5** 从 `packages/views/collaboration/collaboration-detail.tsx`、`workflow.tsx`、`delivery-panel.tsx` 接入。普通任务侧复用 `packages/views/modals/create-issue.tsx`、`packages/views/issues/components/issue-detail.tsx` 和 `comment-input.tsx`。增补共享中英文文案。平台仅处理 Web 与桌面的跨空间导航。
- **D6** 参考 `e2e/collaboration-four-role-acceptance.spec.ts`、`e2e/collaboration-four-role-desktop.spec.ts`、`e2e/collaboration-delivery-web.spec.ts`。以测试提供的可控 Agent 验证执行，不依赖开发者机器的登录态。

## 开发完成的验证清单

- [x] Go 数据库集成测试证明首次提交仅有一条关系和一条普通任务。活动状态下正常派发一次、积压状态按普通规则等待。重放、冲突和事务回滚都没有额外派发，协作 issue 的执行数始终为零。
- [ ] 发起人、实际处理人、继任处理人和仅属于目标空间的成员分别运行查询。验证 API、页面和广播，材料未明确选择前只在原端可见。前后任同处目标空间时，普通可见范围与私有关联权限分别验证。
- [ ] 提交中途模拟断线、响应丢失、权限撤销、转交和第二次往返。验证服务器事实、草稿内容及历史交付版本。目标删除后旧请求不能重新开工。
- [ ] 用小周、小李、小王和小张四个独立账号验证连续转交。让小李先建立自己的开发任务，再连续转交给小王和小张。逐跳验证当前处理人、允许操作、可见材料和交接历史。小张提交后由小周直接验收。另测转回小李复用原任务、退回给其他人及前任旧标签页写入被拒。
- [ ] 在 Web 和 Electron 验证切换目标空间时受众和可用 Agent 同步变化，积压任务只建单。自办者可选择 Agent 并按原完成说明/项目授权结束。分别覆盖仅支持人工合同和缺少人工合同的两类旧服。
- [ ] 先运行 `make sqlc` 并审阅生成差异。按变更运行服务与前端定向测试，随后运行 `make test`、`pnpm test`、`pnpm typecheck`、`pnpm lint`、`make check`。在具备测试数据库和桌面运行环境的机器执行新增 Web/Electron 用例，记录实际执行条数和失败详情。
- [ ] 发布演练涵盖旧客户端配新服务端、新客户端配旧服务端、隐藏新入口后三种状态。分别验证人工交付、已建普通任务和交付历史可用。
