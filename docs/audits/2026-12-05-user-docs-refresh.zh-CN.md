# 近期功能迭代与使用文档同步

核查日期：2026-12-05。重点检查 2026-11-16 至 2026-12-05 的功能迭代，结合当前界面、翻译、权限与查询实现更新文档。开始时 HEAD 为 `54de4a8387`，期间工作区由其他会话推进到 `7a01aa4533`，最终说明按后者的源码校准。本次未创建任务，也未发布或部署。

## 改动范围

更新 11 篇中文使用指南、3 篇对应英文指南，以及服务器内置中文文档包。文档源保持在 `apps/docs/content/docs/`，内置内容由 `scripts/generate-docs-bundle.mjs` 生成。没有修改业务代码、依赖或数据库迁移。

| 使用场景 | 文档 | 核对依据与处理 |
| --- | --- | --- |
| 从帮助入口找到指南 | `index.zh.mdx`、`feature-overview.zh.mdx` | `packages/views/layout/help-launcher.tsx`；新增按近期使用场景查找的入口，明确服务器文档与桌面版本分别更新 |
| 日常导航与常用入口 | `workspaces.{zh.,}mdx`、总览 | `packages/views/layout/app-sidebar.tsx`、`sidebar-navigation-editor.tsx`、`sidebar-navigation-panel.tsx`、`packages/core/navigation/`；修正 AI 对话、新建任务和发起协作入口，补精简/完整模式、本机按服务器与账号保存、更多面板固定入口 |
| 侧边栏和桌面外观 | `desktop-app.{zh.,}mdx`、工作空间指南 | `packages/ui/components/ui/sidebar.tsx`、`apps/desktop/src/renderer/src/components/appearance-settings-tab.tsx`、`apps/desktop/src/shared/appearance.ts`；补宽度预设、键盘调整、五套皮肤、明暗模式及本机多窗口应用范围 |
| 创建和跟进任务 | `issues.zh.mdx`、总览 | `packages/views/modals/`、`packages/views/my-issues/`、`server/internal/handler/issue_table_query.go`；区分手动与智能体创建，说明异步结果核对，修正我的任务四种分类及智能体/AI小队归属 |
| 开始 AI 对话 | `chat.zh.mdx` | `packages/views/chat/chat-page.tsx`、`components/new-chat-button.tsx`；使用当前入口和按钮名，说明首次使用示例、单智能体选择与运行条件 |
| 选择可复用能力 | `mcp.zh.mdx`、`skills.zh.mdx`、总览 | `packages/views/marketplace/marketplace-welcome.tsx`、`marketplace-page.tsx`、`packages/views/skills/components/skill-welcome.tsx`；补齐市场四类能力，并区分示例、模板、已创建配置和后续分配 |
| 人工协作与补充信息 | `collaboration.{zh.,}mdx` | `packages/views/collaboration/information-discussion.tsx`、`workflow.tsx`；按当前问答线程布局描述查找、普通回复与正式提交补充信息，保留原问题和流转记录 |
| 参与者与任务历史 | `collaboration.{zh.,}mdx` | `participants.tsx`、`activity.tsx`、`detail-auxiliary.tsx`、`server/internal/collaboration/access.go`；补当前处理人旁名单入口、管理权限、移除后来源空间授权边界和已加载记录的筛选/排序范围 |
| 文件与交付 | `collaboration.{zh.,}mdx` | `attachment-picker.tsx`；区分草稿选择、删除和正式共享，校准每份草稿 32 文件上限与结果不确定时的恢复操作 |
| 普通任务转协作与私人开发 | 总览、教程、协作指南 | `8a105cf7cb` 及当前协作工作流；普通任务转协作保留原 ID，处理人用自己的 Agent 则创建普通开发任务，两者不能混用 |
| 协作知识 | `collaboration-knowledge.zh.mdx` | `server/internal/service/collaboration_knowledge_runtime.go`、`task_knowledge.go`；移除已退役共享协作 AI 执行的支持承诺，保留普通开发任务的知识规则 |
| 完整上手路径 | `tutorial.zh.mdx` | 当前导航、创建、仓库和普通任务状态规则；更新入口，注明旧截图示例，改用内网 Git 服务步骤，移除固定模型假设，明确执行开始不等于系统自动改变任务状态 |

## 语义复核

独立复核对照当前源码和中英文标签，重点检查权限、保存范围、创建与执行的区别、正式交回和普通回复的区别。发现的两处过度承诺已修正：精简导航编辑器没有排序操作；协作任务不能直接沿用已退役的共享 AI 执行。

已有收件箱延后提醒说明覆盖了近期核心行为，本次只在总览补充其入口，没有重复改写。未逐项重审全部历史说明、英文教程、移动端或所有旧截图，也未执行真实 AI 工作或完整业务端到端回归。

## 验证

- 文档生成成功：44 篇中文页面、112 个资源。
- 临时目录重新生成后逐字节比较：157 个文件一致。
- 排除代码块后检查中文文档：376 处内部链接和 55 处 Markdown 图片引用均有效，页面与锚点可解析。
- `pnpm --filter @multica/docs test`：10 个测试文件、64 项测试通过。
- `pnpm --filter @multica/docs typecheck`：通过。
- `pnpm --filter @multica/docs build`：通过，生成 105 个静态页面；包含 MDX 编译、框架类型与 lint 检查。文档包没有独立 lint 脚本。
- `go test ./internal/docs/... -count=1 -v`：通过，覆盖文档嵌入、白名单、内容拷贝和仅服务器嵌入文档包的约束。
- `go test ./internal/handler/ -run Docs -count=1 -v`：12 项文档接口测试实际运行并通过，覆盖目录、页面、资源、缓存和非法路径。
- 接口测试使用独立数据库 `multica_docs_verify_20261205_55649`。从已核实没有用户、工作空间和其他连接的本地模板克隆，只在克隆库补齐至 906 迁移；测试后删除克隆库。既有开发数据库未用于测试写入。
- `git diff --check`：通过。

以上验证证明文档可编译、链接有效、内置内容与源文件一致，不代表已部署到任何服务器。应用帮助菜单读取当前服务器随二进制发布的文档；需要重新构建并更新服务器后，现有部署才会显示本次内容，单独更新 Desktop 不会替换这份文档包。
