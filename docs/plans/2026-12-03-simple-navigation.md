# 精简导航与常用入口研发计划

> 2026-12-05 归档核对：主体能力已由 `132f09e636` 实现，`6a7841c00f` 和 `6a17d7dca1` 继续完善账号菜单与更多面板内的固定操作。本文保留原始研发分解与验收标准，不应按 W0–W7 重复开发；当前行为见[导航规范](../../.trellis/spec/core/frontend/global-scope-navigation.md)。本次只核对已提交代码，不将下列命令列表或历史记录作为新的验收结果。

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
>
> 历史执行上下文：用户明确要求不创建 Trellis 任务。原计划按下述研发步骤执行，不注册任务、不切换其他会话的活动任务。编写当时的交付仅为需求、技术方案和研发分解，业务代码尚未实施。

**Goal:** 为 Web 与桌面端提供可切换的精简/完整导航，并允许用户固定自己的常用入口，保留全部功能可达性。

**Architecture:** 在现有 Core sidebar preference store 中附加按服务器和用户隔离的菜单偏好。共享 Views 复用现有导航、通知、能力判断和创建流程，新增精简呈现、功能面板与编辑入口；平台适配器和后端保持原责任。

**Tech Stack:** TypeScript、React、Zustand persist、StorageAdapter、TanStack Query、现有 Base UI/shadcn、Vitest、Playwright、现有 Electron 测试壳。无新依赖。

编写日期：2026-12-03。原始代码核对基线：HEAD `315ac130d` 及当时工作树。

## 1. 文档导航与交付定义

| 文档 | 内容 |
| --- | --- |
| [需求说明](2026-12-03-simple-navigation-requirements.md) | 菜单结构、产品决策 D1–D8、需求与验收 R1–R14 |
| [技术方案](2026-12-03-simple-navigation-design.md) | 数据模型、owner 隔离、查询边界、组件划分、兼容与回退 |
| 本文 | 文件落点、步骤依赖、验证命令、交付检查 |

首期采用“常用菜单＋自由固定”，不包含专注工作首页。默认完整，精简可主动开启；所有可用模块可从更多打开。“我的任务”必留，编辑器勾选立即生效，恢复默认只恢复常用入口。

最初规划轮次产出三份文档；当时没有新建任务，没有更改业务实现或正式规范，没有执行功能测试，也没有提交或发布代码。文档后的测试命令是原计划中的研发步骤，不是已通过的验证记录。

## 2. 实施顺序与责任边界

```mermaid
flowchart LR
    W0[W0 基线与回归] --> W1[W1 偏好数据]
    W1 --> W2[W2 目录模型]
    W2 --> W3[W3 双模式侧栏]
    W2 --> W4[W4 更多与编辑面板]
    W3 --> W5[W5 集成设置与双端]
    W4 --> W5
    W5 --> W6[W6 验收与修复]
    W6 --> W7[W7 文档与交付]
```

W3 与 W4 可以在接口固定后并行：W3 独占 `app-sidebar.tsx`，W4 独占新面板文件；W5 由同一集成人接线。不要让多个实现者同时改主侧栏。测试与文案按对应模块归属，合并时逐项核对。

以下是研发工作包，不是 Trellis 任务。建议按包形成小而可回退的提交，遵守仓库 conventional prefix 与 Lore trailers。估算为熟悉仓库的工程师约 5–7 个工作日，包含自动化与双端验收；生产验收环境故障及现有无关失败另计，不是交付承诺。

## 3. W0：确认基线、锁住现有行为

目标：保护已完成的导航、协作和固定项行为，避免从旧快照覆盖其他会话修改。

1. 读取根 `CLAUDE.md`、`global-scope-navigation.md`、受影响包规范、实际脚本与当前 diff。
2. 对照最新工作树核对本文列出的函数、文件及 E2E 环境要求。记录重叠修改，保留其他人的暂存状态和未提交内容；若需隔离，在与必要当前工作一致的基础上建立工作分支，不整体搬运无关修改。
3. 运行现有偏好和侧栏回归（见下方命令 A）。记录成功、失败和环境限制；已有失败必须单独定位，不能通过删除断言规避。
4. 在 `app-sidebar.test.tsx` 确认/补齐完整模式基线：默认目录、能力开关、账号预览不发工作空间请求、协作创建草稿和焦点。已覆盖的契约不重复写同义测试。
5. 在整理目录或通知读取前，确保这些行为具有真实断言。清理范围仅为静态目录抽取和双模式共享数据，不重构路由/实体 pins。

完成条件：现有行为有明确回归入口；已知基线问题有记录；未覆盖的必要回归先补齐。对应 R2、R8–R13。

## 4. W1：偏好数据与身份隔离

文件：

- 新增 `packages/core/navigation/sidebar-navigation.ts`、`sidebar-navigation.test.ts`。
- 修改 `packages/core/navigation/sidebar-preferences.ts`、`sidebar-preferences.test.ts`、`index.ts`。
- 新增 `packages/views/layout/use-sidebar-navigation-preferences.ts` 及其 `.test.tsx`。
- 必要时扩展 `packages/core/platform/session-cleanup.test.ts`，无需为本功能改清理实现。

步骤：

1. 先在 Core 测试默认 full、推荐 ID、重复/未知 ID、合法空数组只保留 myIssues、重置入口不改 mode。
2. 再覆盖 legacy groups、坏记录/JSON、存储失败、A/B 用户和同用户不同服务器隔离；明确空 Web base URL 合法，session/workspace 不参与 owner。
3. 跑新增测试，确认失败来自未实现行为；实现默认常量、归一化、owner 函数及附加 `navigationByOwner` 映射。
4. 保持存储 key/version 和 groups 契约；读旧数据不重置其他字段，所有 setter 显式接收 owner。
5. 实现共享 Hook：真实认证身份、稳定 fallback selector、客户端 hydration、读取完成后再编辑。身份变更无需先把上一人的值写入全局“当前偏好”。
6. Hook 测试覆盖初始 render、hydration、同一实例侧栏/设置订阅同步、登出/换号和服务切换；API/用户尚未就绪时不落盘。
7. 验证 R1、R3、R4、R7、R14；将 Core 数组/owner 矩阵留在纯单测，不通过 DOM 再跑一遍。

纯逻辑测试采用 node 环境；涉及真实 window/SSR 分支的测试保留对应浏览器环境，不能为了速度将分支绕过。

## 5. W2：提取目录并定义显示规则

文件：

- 新增 `packages/views/layout/sidebar-navigation-model.ts`、`sidebar-navigation-model.test.ts`。
- 小范围修改 `packages/views/layout/app-sidebar.tsx` 的静态定义引用。
- 复用 `packages/core/paths/account.ts` 与 `packages/views/layout/route-icon-components.tsx`，通常不需要修改。

步骤：

1. 先写纯函数用例：完整目录不变；精简推荐项；取消固定后的完整发现；可用/不可用/未知能力；账号预览及无工作空间。
2. 覆盖 query/hash 下协作当前处理、参与、通知、管理的活动状态；业务子页对应父模块；当前入口未固定时 More 被标记。
3. 将既有 nav 数组移到共享模型，使用现有路由键和本地化名称；避免为两种模式各维护一套 href 或能力判断。
4. 实现目录与可见性计算。迭代/分拣台只使用已有 capability 输入；模型不发请求、不读存储、不修改 API workspace。
5. 为新增 ID 和 Views 目录加入穷尽类型约束；解析不认识的 ID 时由 W1 正常化，不靠类型强转跳过。
6. 运行模型测试及 W0 回归，证明抽取阶段尚未改变完整模式。

完成条件：R5、R6、R8、R10 的决策只有一个可测试来源；完整模式基线仍成立。

## 6. W3：双模式侧栏与通知呈现

文件：

- 修改 `packages/views/layout/app-sidebar.tsx`。
- 新增 `packages/views/layout/sidebar-navigation-mode-control.tsx`。
- 新增 `packages/views/layout/sidebar-display-mode.test.tsx`；扩展 `app-sidebar.test.tsx` 中现有数据边界用例。
- 尽量不修改 `packages/ui/components/ui/sidebar.tsx`；只在验证暴露通用原语缺陷时另行限定修复。

步骤：

1. 先写“切模式不调用导航、不重挂页面/协作创建实例、不清空草稿”的失败用例。
2. 接入 W1 的当前 owner 偏好和 W2 的目录输出，增加精简呈现及始终可达的模式控件。
3. 将必要的通知读取和菜单摆放解耦，确保真实 workspace 查询仍在真实分支，协作 observer/WS invalidation 只保留一套。
4. 精简布局放置常用入口、More 占位、原实体固定列表、独立 inbox/协作通知和底部工具。完整模式保持既有结构。
5. 扩展创建弹层的焦点返回到“实际触发入口→可见 More→平台侧栏按钮”；保持创建组件在 Sidebar 外，保留原 owner key。
6. 加入 chat 取消固定后的未读 More 提示；验证未知不是 0，两个通知入口不相加。
7. 验证展开/图标/Sheet 三种形态与模式独立，宽度和自动折叠偏好没有被重置。

完成条件：R1、R2、R6、R9–R13；More/编辑暂由 W4 接线前不单独发布。

## 7. W4：更多功能与常用入口编辑

文件：

- 新增 `packages/views/layout/sidebar-navigation-panel.tsx` 及其 `.test.tsx`。
- 新增 `packages/views/layout/sidebar-navigation-editor.tsx` 及其 `.test.tsx`。
- 修改 `packages/views/locales/en/layout.json` 与 `zh-Hans/layout.json`。

步骤：

1. 用实际 Base UI 原语写交互测试：搜索筛选、空结果、链接与动作、Escape、checkbox、恢复默认、焦点交接。
2. 实现一层分组目录；所有可用业务目的地可发现；协作动作区分明确打开、恢复和创建，不嵌套菜单。
3. 实现编辑 Sheet：myIssues 必留、其他可选、取消固定不删除业务数据、重新固定追加末尾、恢复推荐顺序。
4. 对不可用或能力未知项保留固定状态并说明原因；UI 不主动启用功能、不请求 workspace 能力。
5. 窄屏以一个面板持有 focus trap；关闭回到可见触发点。移动端 Web 仍可操作全部选项。
6. 开关/勾选即时更新；临时搜索和弹层开合仅本地状态，不进入持久化。
7. 搜索名称与常见英文模块词使用已有名称/词条，无须引入新的模糊搜索依赖。

完成条件：R3–R6、R8、R10、R12；无拖拽或多层权限配置。

## 8. W5：集成设置与平台接线

文件：

- 集成 W4 到 `packages/views/layout/app-sidebar.tsx`。
- 修改 `packages/views/settings/components/preferences-tab.tsx`、`.test.tsx`。
- 修改 `packages/views/locales/en/settings.json` 与 `zh-Hans/settings.json`。
- 验证 Web `platform/account-shell.test.tsx`、`scope-shell.test.tsx` 和 Desktop 现有 shell/account-tab 测试；只在确需 props 接线时改平台实现。

步骤：

1. 侧栏与设置共用 mode 控件、editor 和偏好 Hook，避免第二份状态和默认值。
2. 测试在偏好设置中切换后侧栏即时更新，编辑器的恢复默认不切换模式。
3. 集成 More、协作聚合入口、通知提示；确认取消固定/重新固定/隐藏当前功能后的导航与选中态。
4. 验证账号无 workspace、加载中/失败、切 workspace 和服务切换；同一人换工作空间不换偏好。
5. 测试已打开业务创建对话框时改变模式和响应式形态，草稿及源 workspace 保持；关闭后焦点返回正确。
6. 确认 Desktop 48px 顶部拖动区、外置侧栏按钮及图标栏留白没有变化；快捷键、Cmd/Ctrl 点击继续走既有适配器。

完成条件：R1–R14 具备自动化覆盖归属，没有未接线入口。现有完整模式测试明确使用完整模式，以保护原覆盖范围。

## 9. W6：生产 Web 与实际 Electron 验收

文件：新增 `e2e/sidebar-display-mode.spec.ts`，必要时新增同名 fixture；保留并运行 `sidebar-icon-rail.spec.ts`、`global-scope-navigation.spec.ts`、`settings-preferences.spec.ts`。

先运行窄范围单测、类型检查、lint，再进入真实双端验收。新增端到端用例至少包括：

| 场景 | 必须观察的事实 |
| --- | --- |
| 存储为空/旧 groups → 选择精简 → reload | 默认 full、原 groups 保持、用户选择恢复 |
| 自由固定 → 切 workspace → 登出再登录 | 选择保留；其他用户/服务器看自己的配置 |
| 取消固定当前功能 → More → 深链接 | 页面仍在；More/具体目的地正确选中；原权限继续校验 |
| 在有未提交评论/创建草稿时切模式 | 内容实例及草稿保留，不触发额外导航 |
| 无 workspace 与目录失败 | 协作及其通知、模式与编辑可用；workspace query 不被菜单触发 |
| 迭代/分拣台关闭再恢复 | 不可用入口不能点；固定意愿没有被删除 |
| chat、inbox、协作通知 | 数值来源独立，当前会话排除规则保持，未知状态不伪造 0 |
| 关闭 More/编辑/协作创建 | 实际焦点位于可见控件；窄屏没有叠加 focus trap |
| 原有固定内容 | 任务/项目/视图正常打开、重排和重试；不是仅检查列表出现 |

视觉及输入组合：1440px 展开、1100px 图标栏、390px 窄屏、短窗口、实际 Electron 200% zoom 下 450×500 CSS px；中文/英文、明/暗主题、键盘和粗指针目标。用截图和真实边界/点击检测验证，不用 class 断言冒充视觉证据。

Electron harness 验证真实 Electron 加载构建的 renderer/preload；不等同于安装包、完整生产 Main 生命周期或物理触屏验收。报告必须明确实际跑了 Web 和 Desktop 用例，不能将 skipped 当通过。

## 10. 验证命令

从仓库根目录运行。下列命令已对照现有 package scripts 和测试落点，新增文件须完成后再加入执行。

### A. 现有基线

```bash
pnpm --filter @multica/core exec vitest run navigation/sidebar-preferences.test.ts navigation/scope-history.test.ts
pnpm --filter @multica/views exec vitest run layout/app-sidebar.test.tsx layout/sidebar-navigation-group.test.tsx layout/sidebar-accessibility.test.tsx layout/sidebar-auto-collapse.test.tsx layout/sidebar-resize.test.tsx layout/sidebar-pins.test.tsx layout/sidebar-pin-recovery.test.tsx settings/components/preferences-tab.test.tsx
```

### B. 新增行为及平台

```bash
pnpm --filter @multica/core exec vitest run navigation/sidebar-navigation.test.ts navigation/sidebar-preferences.test.ts platform/session-cleanup.test.ts
pnpm --filter @multica/views exec vitest run layout/sidebar-navigation-model.test.ts layout/use-sidebar-navigation-preferences.test.tsx layout/sidebar-display-mode.test.tsx layout/sidebar-navigation-panel.test.tsx layout/sidebar-navigation-editor.test.tsx settings/components/preferences-tab.test.tsx
pnpm --filter @multica/web exec vitest run platform/account-shell.test.tsx platform/scope-shell.test.tsx
pnpm --filter @multica/desktop exec vitest run src/renderer/src/components/desktop-layout.workspace-gate.test.tsx src/renderer/src/components/desktop-layout.test.tsx src/renderer/src/stores/account-tab.test.ts
pnpm exec turbo run lint typecheck --filter=@multica/core --filter=@multica/views --filter=@multica/web --filter=@multica/desktop --concurrency=1
pnpm check:ui-exports
```

### C. 生产构建及端到端

```bash
bash scripts/check.sh e2e/sidebar-display-mode.spec.ts e2e/sidebar-icon-rail.spec.ts e2e/global-scope-navigation.spec.ts e2e/settings-preferences.spec.ts
```

该入口保留前面的静态检查、TS/Go、生产构建和独立环境步骤，仅筛选末段 Playwright 文件。`make check ARGS=...` 不会按这份参数过滤 E2E，不要使用该写法声称已缩小范围。

如已按项目规范准备并核对过专用生产环境，可用 `make env-exec` 执行同一批 Playwright 文件；先检查 `make status ARGS="--json"`，确认环境/构建归属及 `COLLABORATION_E2E_API_URL`、`DATABASE_URL`、`COLLABORATION_ELECTRON_RENDERER_URL` 等实际注入。Playwright 本身不自动启动服务器，`next dev` 和仅 renderer 浏览器模拟均不算生产双端验收。

最终按仓库完整交付要求运行 `make check`。前序验证已满足且无新增变化时不重复扩大测试；如果完整检查遇到现有无关失败，分别报告本改动证据与基线问题，不宣称全量通过。

## 11. W7：规范、提交与交付

1. 对照 R1–R14 填写实际验收证据和未覆盖项；本计划中的命令列表不能替代执行记录。
2. 更新 `.trellis/spec/core/frontend/global-scope-navigation.md`，记录新增偏好、内容/宽度分离、窄屏模式选择、More 和焦点回退契约；保留完整模式原行为。
3. 按仓库现有用户文档/变更说明流程补充“如何开启、如何恢复、只在本机保存”；不要在没有发布时写入已发布声明。
4. 独立审查权限/作用域、数据所有权、hydration、未读、草稿与焦点；只修改本范围问题。
5. 使用小范围提交及 Lore trailers，记录为什么首版默认 full、没有后端同步、实际测试范围。只提交本次文件，不夹带已有工作。
6. 验证回退：界面切 full 即恢复原目录；取消发布代码无需 DB 操作。记录旧实现可能忽略/覆盖附加偏好字段的可接受结果。

## 12. 主要风险与退出条件

| 风险 | 处理与证明 |
| --- | --- |
| 将账号协作当成工作空间模块 | 明确目录 scope；零 workspace / preview 无请求回归 |
| 持久偏好串账号/串服务器 | 显式 owner map，包含空同源地址、登出/切服务测试 |
| 模式切换重挂草稿或失去焦点 | 不按 mode key 组件；真实输入、关闭和响应式用例 |
| UI 位置变更导致通知不更新 | 单一数据来源，模式分支不复制或移除必要观察者 |
| 误覆盖旧分组或实体 pins | 附加字段、reset 限定当前 owner、原 pins 回归 |
| 端到端环境没启动却显示绿色 | 报告真实 executed/passed/skipped；双端均有实际执行证据 |
| 工作树并行变更导致方案失效 | W0 重检 diff，按文件分配，集成后重新验证 |

研发完成必须同时满足：所有入口可达、两模式互切不丢工作、偏好隔离与恢复正确、完整模式回归无新增失败、目标生产 Web/实际 Electron 用例执行通过、规范与用户说明一致。截图好看或单元测试通过，都不能单独判定交付完成。
