# 方案 A 研发分解与验收计划

## 当前状态

用户已于 2026-12-05 明确确认本版规划，原任务已启动。W1–W5 已完成。Web／Electron 生产旅程各通过，最终导航回归均通过，W6 独立检查与证据审阅已通过，业务变更已提交，任务归档与会话记录随收尾完成。此功能在相同组件上形成一条完整验收链，因此保持一个 Trellis 任务，以工作包分解，不创建可独立发版的虚假子任务。

## 工作包与依赖

| 工作包 | 交付内容 | 主要责任文件 | 前置 | 验收 |
|---|---|---|---|---|
| W1 展示规则与回归基线 | 阶段/身份映射，当前访问布局稳定策略，锁定原操作及导航行为 | Views 展示 helper（如需要）、现有 detail/delivery/workflow 测试 | 最终规划批准 | AC1、AC4、AC8 |
| W2 单份 Workflow 的布局组合 | 已渲染 workflow/deliveryActions 槽位，按钮位置分配，feedback/recovery/focus 单 owner | workflow.tsx、workflow.test.tsx、source-bridge.test.tsx | W1 | AC3、AC4、AC5 |
| W3 当前交付与详情层级 | Panel current/history 槽位、A 主区、元信息/依据/要求组合、标签与权限事实 | delivery-panel.tsx、collaboration-detail.tsx、两种 collaboration.json、对应测试 | W2 | AC1、AC2、AC3、AC8 |
| W4 历史摘要与真实空态 | 按需读取、已确认空态、逐记录展开、分页错误与精确目标 | delivery-panel.tsx、delivery-panel.test.tsx、Detail 集成回归 | W3 | AC6、AC7、AC10 |
| W5 适配与跨端集成验收 | 窄容器/长文/中英/亮暗/键盘/实际 Web+Electron，恢复原请求和滚动路径 | 共享样式细节、现有 E2E spec/fixtures、task evidence | W4 | AC5、AC7、AC8、AC9、AC10 |
| W6 独立检查与交付 | 规范更新、需求追踪、质量门、变更与风险报告 | 详情规范、task 证据及文档 | W5 | AC1–AC10 全部有证据 |

依赖：W1 → W2 → W3 → W4 → W5 → W6。W2–W4 共享生产文件，交给同一个实现 owner 顺序完成；可并行安排只读测试设计/风险检查，不并发编辑这些文件。

## W1：确认基线与规则

- [x] 读取任务 PRD/design、curated context、当前 CLAUDE.md；重新记录 HEAD 和有关文件差异，保留其他会话改动。
- [x] 选择现有适用 worktree/branch 后再开始业务改动；新建分支使用 `codex/`。不得把其他工作并入本任务。
- [x] 复用 Core `deriveCollaborationDetailState`，禁止复制权限判定。仅复杂度值得时增加小型 Views 纯展示 helper。
- [x] 在正确层级补上 pending-first/other-requirements-first、current/latest、refresh-stability 的行为回归；纯映射用 node 测试，不重跑 Core 权限完整矩阵。
- [x] 验证原 workflow/Panel/Detail/SourceBridge 的相关基线，保存真实结果。已有无关失败单独记录，不能以改断言掩盖。

## W2：Workflow 组合边界

- [x] 实现 design.md 的 rendered layout slots；单份 Workflow、mutation、draft owner 和 Dialog。
- [x] 仅待验收关联动作移到 deliveryActions；自行完成、信息返回/修复与 legacy 行为保留原路径。
- [x] 保证主动作不重复、更多菜单唯一、非授权角色无假按钮，locked/pending 和原请求恢复可达。
- [x] 显式处理 footer 在原 section 外的 recovery/focus refs；弹窗和外部 feedback 仅有一个可见 owner。
- [x] 更新真实 Workflow 接线测试与 Detail mock，避免测试 mock 跳过 renderLayout 造成假通过。
- [x] 回归 embedded/constrained、退出/丢弃、查看讨论后恢复、参与者操作及完成授权提示。

## W3：当前交付与详情组合

- [x] 保持 Panel query、consumed ref 和 scoped root，通过 current/history 插槽输出布局。
- [x] current/requirements/history 固定父链及 key，current 区域与 description 区域语义互不包含。
- [x] 实现当前访问顺序选择及身份重置；后台更新即时更新事实/动作，保留阅读位置与草稿。
- [x] 主交付区聚合元信息、突出结果、清晰分隔依据，保留受限 RichContent/正式文件/来源/真实决定/知识状态。
- [x] 中文与英文成对新增或调整标签；短句预览不得演变成对原文的摘要替换。
- [x] 保持共享 SubmissionRecord 在历史和验收表单里的正常字号、完整语义。

## W4：历史精简

- [x] 未读取、读取中、失败、部分加载、确认无更早记录和已有 prior 分开。
- [x] 为已确认空态保留同身份/同 revision 读取完成观察；失效恢复未知，关闭时不新增读取。
- [x] 空态替换按钮时，仅在按钮仍持有焦点的情况下以 preventScroll 聚焦稳定历史标题/状态；补上该异步转换及用户已移开时不抢焦点的 Panel 回归（AC6、AC9）。
- [x] 单条历史摘要含真实 author/time/decision，展开复用原记录；禁止猜测版本数。
- [x] 显式历史目标自动打开祖先及条目，并沿用原 consumed gate 和局部 root 查找。
- [x] 失败停止自动翻页、手动 retry/more 可达；最多 10 页的既有界限保留。

## W5：真实页面验收

- [x] 构建 production Web 和本 checkout 的 Electron renderer；验证 API/数据库/来源文件/服务进程属于本次环境。
- [x] 跑真实“提交 → 补充信息 → 退回修改 → 重新提交 → 精确验收”链，检查普通讨论不构成门槛。
- [x] 验证未知验收回执通过原 GET 恢复，无第二次 POST；弹窗及原请求恢复焦点正确。
- [x] 重复打开要求/提交/历史/评论锚点；Web 返回、Desktop scope resume、通知返回保持原有恢复。
- [x] 成批检查桌面 1440px、窄桌面容器、390px、200% 放大；包含多段结果、长依据、表格/代码、长名及附件失败。
- [x] 对中英、亮暗主题及等待/失败/已完成无验收/重开含旧 latest 做代表性截图；验证粗指针 44px 和实际键盘。
- [x] 使用方案 A 参考图做 visual-verdict，先完整实现再一轮成批检查、一次集中修正、最多一轮确认；通过标准至少 90，并记录证据限制。

## W6：检查与交付

- [x] 独立 trellis-check 审核文件边界、复用、状态矩阵、权限、查询、焦点与验收证据。
- [x] 将现有详情规范中的始终要求优先/按钮在正文前改为本任务阶段化契约，并记载单 owner/空态观察/测试边界。
- [x] 执行适用 lint/typecheck/tests/static analysis；新增变化或失败才扩大重复检查。
- [x] 记录每个 AC 的 pass/fail/not-run/blocked 和实际命令；缺少原生环境不能用 Web 截图代称 Electron 通过。
- [x] 完成差异审查、只包含本任务文件的 Lore 提交（如后续授权范围包含提交）、会话记录与归档。不得在规划阶段提前勾选。


## 验证命令（执行证据见 research/implementation-progress.md）

从 repo 根运行；如增加纯展示测试，把其准确路径加入第一组。

```bash
pnpm --filter @multica/views exec vitest run collaboration/collaboration-detail.test.tsx collaboration/delivery-panel.test.tsx collaboration/workflow.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts
pnpm --filter @multica/core exec vitest run collaboration/presentation.test.ts collaboration/delivery-history.test.ts
pnpm lint
pnpm typecheck
pnpm test
pnpm check:ui-exports
pnpm knip
```

复用 `e2e/collaboration-detail-journey.spec.ts` 和 `e2e/global-scope-navigation.spec.ts`，不另建一套同义大流程：

```bash
make up C=api,web ARGS="--web-mode production"
make status ARGS="--json"
# Configure the recorded task-owned API/DB and built Electron renderer,
# and satisfy the exact provenance requirements described below first.
make env-exec ARGS="-- pnpm exec playwright test e2e/collaboration-detail-journey.spec.ts e2e/global-scope-navigation.spec.ts --workers=1 --retries=0"
```

默认 Playwright 配置只声明 chromium；Electron 由现有 fixture 启动，不使用不存在的 `--project=electron`。Detail journey 要求 `COLLABORATION_DETAIL_PROVENANCE_FILE`；global-scope 要求匹配 API/DB，Desktop 另需 renderer URL。实际准备以 `research/history-navigation-and-validation.md` 和当前 E2E 规范/fixture 为准，条件不满足的 skip 不能计作通过。若集成更广或需要完整流水线，使用现成 `make check`，其自带独立环境，不能指向正在开发的 Next dev 服务。

静态视觉检查：对变更 UI 文件运行一次 impeccable detector，人工核实命中；它不能替代状态、键盘和视觉验证。项目既有 knip/全库测试失败需对比基线并归因，不为本任务顺手清理无关模块。

## 实施入口与退出标准

实施前：最新规划获得用户后续明确批准 → manifest 校验通过 → 重新确认任务及工作树 → `task.py start` → 按 W1–W6 执行。用户已确认且 task.py start 已执行；当前为 in_progress。

退出标准：所有 AC 有相应证据、任务内没有未解决缺陷、实际测试状态如实记录，规范与实现一致。生产 API、数据库与依赖范围仍为零变更。
