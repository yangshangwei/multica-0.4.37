# Personal-work Creation Option A Implementation Plan

> Execution note: implementation started on 2026-12-06 against the existing working copy. Results are recorded below; unchecked work is not yet accepted.

**Goal:** 落地已选择的方案 A，使目标工作空间可搜索、初始状态前置并可理解，创建预览真实反映当前选择。

**Architecture:** 继续以共享 `packages/views` 表单承载 Web/Desktop，组合现有选择器与头像。先修正状态目录的显式空间请求，再为本表单提供可靠的预览确认策略；不修改后端执行规则或草稿格式。

**Tech Stack:** React、TypeScript、TanStack Query、Base UI/shadcn、i18next、Vitest/Testing Library、Playwright；已有 Go 测试提供业务语义证据。

关联：[需求说明](2026-12-06-personal-work-creation-a-prd.md) · [设计](2026-12-06-personal-work-creation-a-design.md)

## 1. 实施基线与范围

- 用户已选方案 A 并授权实施；本次继续时已确认建立 Trellis 任务，沿用原规划完成研发。
- 当前工作副本中已有智能体选择器及对应测试的未提交修改，属于此前已完成工作。实施前保存当前差异基线，不能覆盖或回退。
- 无新依赖、无新后端接口、无数据库或草稿迁移；禁止顺带整理无关 UI。
- 实施前阅读根 `CLAUDE.md`、开发规范、views/core 对应规范与共享选择器规范。以本文件中的验收 IDs 跟踪结果。

## 2. 任务与依赖

| 任务 | 内容 | 依赖 | 主要责任 | 对应需求 |
| --- | --- | --- | --- | --- |
| T1 | 状态目录请求与预览确认边界 | 无 | core/API 开发 | FR-05、FR-09、FR-10 |
| T2 | 工作空间搜索选择组件 | 无 | views 组件开发 | FR-01～FR-04 |
| T3 | 状态选择器表单适配与双语文案 | 无；文案与 T2 协调 | views 组件开发 | FR-06～FR-08 |
| T4 | 方案 A 表单布局与真实预览集成 | T1、T2、T3 | 表单集成负责人 | FR-05～FR-11 |
| T5 | 集成回归与已有流程测试同步 | T4 | 测试/集成负责人 | AC-01～AC-10、AC-12 |
| T6 | Web/Desktop 视觉与交互验收 | T5 | 验收负责人 | AC-11、AC-12 |
| T7 | 独立审查、文档同步与交付 | T6 | 主负责人 | 全部 |

T1、T2、T3 可以在文件所有权明确时并行。`personal-work-issue.tsx` 只由 T4 修改；locale JSON 由 T3 统一维护，T2 先提供所需 key。T5/T6 不能在依赖仍变动时宣称最终通过。

## 3. 分任务研发清单

### T1 — 修正数据作用域与预览确认语义

**文件**

- 修改：`packages/core/api/client.ts`、`packages/core/api/schemas.ts`、`packages/core/issue-statuses/queries.ts`。
- 测试：扩充 `packages/core/api/personal-work.test.ts`、`packages/core/issue-statuses/queries.test.ts`；若现有测试组织不适合，可新增明确的 `packages/core/api/issue-statuses.test.ts`。

**步骤**

1. 添加失败用例：环境空间 A 与目标 B 不同、环境无空间、取消信号；断言 UUID 头指向 B、旧 slug 头清空，以及信号正确传递，不能只断言缓存键。
2. 给 `listIssueStatuses` 增加可选显式 workspace/signal 参数，查询函数传递 wsId 和 signal，沿用访问拒绝处理。
3. 添加失败用例：预览确认模式下 `{}`、null、缺字段、负数/小数/非数计数、计数与触发数组长度不一致、错误数组、HTTP 失败不产生已确认零结果。
4. 为 `previewIssueTrigger` 增加本表单可启用的 `requireValidResult` 选项；复用一次传输，schema 校验并将无法确认映射为查询错误。
5. 覆盖有效零、有效正数、新建预览的空 issue ID、额外未知字段和原调用方式，确认其他消费者仍保持原兼容行为。
6. 对合法 `blocked`/触发结果关系记录明确策略；不要把未知 reason code 直接映射成业务承诺。
7. 记录并保留现有状态目录 `{}`/异常回退为 `statuses: []` 的行为，测试与 T4 的消费契约一致：已知内置 key 可继续经过严格预览确认，自定义 key 必须重试或重选。不能把空回退视为权威删除通知。

**验收**：AC-02、AC-04、AC-07、AC-08 的 API 层前提满足；不变更全局工作空间镜像。

### T2 — 工作空间搜索选择组件

**文件**

- 新增：`packages/views/collaboration/personal-work-workspace-picker.tsx`、同名 `.test.tsx`。
- 复用：`PropertyPicker`、`PickerItem`、`WorkspaceAvatar`、现有拼音匹配工具。

**步骤**

1. 写真实基础控件测试：名称/slug 搜索、同名不同 ID、无结果、当前选中与 Enter 选择、Escape 焦点返回。
2. 实现受控 selectedId/onSelect，内部仅保存 open/query。目录由父级传入，不另建 Query/store。
3. 实现全宽两行身份按钮、选中勾选、列表滚动、视口边界、44px 触控目标和完整可访问名称。
4. 覆盖首屏加载、错误重试、空目录、有缓存刷新失败、disabled 后关闭面板；搜索清空不丢已选值。
5. 读取 T3 提供的双语 key，避免提交临时中文硬编码。

**验收**：AC-01～AC-03、AC-10；组件级不发送创建请求、不切换全局路由。

### T3 — 状态选择适配与文案

**文件**

- 修改：`packages/views/issues/components/pickers/status-picker.tsx` 及 `.test.tsx`。
- 修改：`packages/views/locales/en/collaboration.json`、`packages/views/locales/zh-Hans/collaboration.json`。

**步骤**

1. 通过可选回调增加状态行说明，默认没有回调时维持原行结构和行为。
2. 使用已有 `StatusOption` 的 key/category/label/color；不要复制目录、颜色或搜索算法。
3. 补齐工作空间搜索、状态标签/说明、预览标题/指引/错误/重试等中英文 key；先搜索可复用项，再新增。
4. 测试内置与自定义名称、类别说明、归档不作为可选项；保留已有图标颜色和选中语义测试。
5. 将完整字段名与选中值的无障碍描述约定交给 T4，不改所有调用方的默认名称。

**验收**：FR-06～FR-08 的显示接口可用，普通任务 StatusPicker 现有测试通过。

### T4 — 组装方案 A

**文件**

- 修改：`packages/views/collaboration/personal-work-issue.tsx`。
- 测试：`packages/views/collaboration/personal-work-issue.test.tsx`。

**步骤**

1. 用 T2 替换原工作空间 Select，删除已无用途的 Select imports；保留空间 ID、恢复条目和 `WorkspaceSlugProvider`。
2. 将智能体与初始状态放在同一响应式字段组；使用完整宽度的表单按钮，状态采用现有 `StatusPicker` 自定义 trigger。
3. 在字段下加入持续说明；按设计 §2.2 的目录判定表验证选中状态。空目录回退允许已知内置项走严格预览，未确认自定义值保留并可刷新/重选；已归档值不可提交，不用默认 todo 掩盖问题。
4. 提供受控状态面板开关、原生 disabled 与回调守卫，锁定时关闭面板。
5. 将既有预览查询启用 T1 确认策略；显式传 workspace ID 与 signal；保留以账号、空间、智能体、状态区分的 key。
6. 按设计中的优先级渲染“创建预览”区域：未就绪、加载、失败、受阻、零/正数结果；重试只刷新相关读取，不重发创建。
7. 统一按钮和 create 函数的提交条件，包括当前有效选择和有效预览；保留重复请求、恢复、冲突和确认后导航逻辑。
8. 调整弹窗宽度、内容滚动和底部可见范围说明；不要因开关面板或预览刷新而重建表单。

**验收**：AC-04～AC-10；一次选择、搜索、修改状态产生零次创建 POST；提交参数与当前选择一致。

### T5 — 回归测试及既有流程更新

**文件**

- 主要：`packages/views/collaboration/personal-work-issue.test.tsx`。
- 同步：`e2e/collaboration-personal-work.spec.ts`、`e2e/collaboration-personal-work-compat.spec.ts`。
- 数据语义复用现有 core/Go 测试，不在 DOM 测试重跑所有 parser 矩阵。

**步骤**

1. 当前表单测试将 `StatusPicker` 整体替换为静态 Todo 按钮；新增状态行为测试必须使用真实控件，不能沿用该 mock 证明新行为。
2. 建立 A/B 不同自定义状态目录，覆盖 A → B → A 的标题、描述、agentId 和 status 恢复，以及真实请求头。
3. 使用受控延迟 Promise 验证旧空间/旧状态预览迟到；加入目录失败与失效状态恢复。
   单独覆盖空目录/格式兼容回退：界面仍提供内置选项且可在严格预览通过后创建；已保存自定义 key 不能创建，但也不能被误报成已删除或静默替换。
4. 覆盖预览有效零/正数、加载、失败、格式异常和重试。格式矩阵在 API 测试，DOM 只检查“无法确认”入口与提交保护。
5. 验证键盘与无障碍名称/值描述；焦点在嵌套面板时 Escape 不误关整个弹窗。
6. 更新现有 E2E：工作空间由 combobox 改为命名按钮 + workspace option；状态由可变值 Todo 改为稳定字段名 Initial status，再选择对应 option。
7. 保留已有 backlog 零执行、丢失响应恢复、冲突及旧版本兼容断言，不通过删断言或新增 skip 获得通过。

**验收**：相关行为各有唯一的主要测试层；原有智能体搜索和权限过滤覆盖保留。

### T6 — 视觉与真实环境验收

**产物**：独立证据目录中的运行说明、截图和结果记录；不将模拟原型当作生产实现。

1. 先使用编译后的真实共享表单和受控 API，验证 UI；再按现有 fixture 的前置要求运行实际 Web/Electron 流程。
2. 批量检查中文/英文、浅色/深色、375×667、390×844、1280×900、弹窗最大化；允许组合覆盖，关键布局至少各有宽/窄截图。
3. 使用长中文名称、长 slug、同名空间、长自定义状态，检查水平溢出、截断、完整描述和滚动。
4. 检查菜单边界、搜索焦点、Enter、Escape、触控目标；确保创建预览与底部按钮可读可达。
5. 实测目标空间状态目录、真实 preview 请求和待规划零入队。不得调用用户安装的真实智能体来做默认测试。
6. 每轮先记录视觉判断再修改；集中修正后复查一轮。保留完整截图，避免裁掉弹层或底部按钮。

**验收**：AC-11、AC-12。分别记录组件/模拟 API/真实后端/原生 Electron 的证据；未运行项标为未运行。

### T7 — 独立审查与交付

1. 审查权限、数据作用域、请求恢复、共享组件默认行为、文案真实性及改动范围。
2. 按实际实现，在已有相关规范中记录工作空间显式请求及本表单的确认策略；不把未实现设计写成既有契约。
3. 检查代码差异、翻译 key、测试和截图路径；移除临时调试代码。
4. 以原子变更交付：数据正确性、UI 集成、验证。若提交，遵循 Conventional 前缀和 Lore 决策记录；不混入工作副本中的无关变更。
5. 更新任务完成情况及已知限制；汇报变更文件、复用/删除内容、验证证据和未验证项。

## 4. 具体验证命令

从仓库根目录运行；下列是计划命令，本文编写期间没有执行这些研发验收。

```sh
# 数据边界：新增了独立 issue-statuses API 测试时，在本命令中追加该文件。
pnpm --filter @multica/core exec vitest run api/personal-work.test.ts issue-statuses/queries.test.ts

# 组件与集成：完成 T2 新文件后运行。
pnpm --filter @multica/views exec vitest run collaboration/personal-work-workspace-picker.test.tsx collaboration/personal-work-issue.test.tsx modals/quick-create-actor-picker.test.tsx issues/components/pickers/status-picker.test.tsx issues/components/pickers/property-picker.test.tsx

# 类型与最终静态检查。
pnpm --filter @multica/core typecheck
pnpm --filter @multica/views typecheck
pnpm typecheck
pnpm --filter @multica/core exec eslint api/client.ts api/schemas.ts api/personal-work.test.ts issue-statuses/queries.ts issue-statuses/queries.test.ts
pnpm --filter @multica/views exec eslint collaboration/personal-work-workspace-picker.tsx collaboration/personal-work-workspace-picker.test.tsx collaboration/personal-work-issue.tsx collaboration/personal-work-issue.test.tsx issues/components/pickers/status-picker.tsx issues/components/pickers/status-picker.test.tsx
git diff --check

# 真实流程：必须先配置符合 fixture 要求的隔离 API、数据库、Web 和 Electron renderer。
pnpm exec playwright test e2e/collaboration-personal-work.spec.ts e2e/collaboration-personal-work-compat.spec.ts --project=chromium
```

两个 existing E2E 由 `MULTICA_PERSONAL_WORK_E2E=1` 及对应的隔离环境约束启用。仅看到 skip 不能计为通过；也不能只设置开关却沿用错误数据库或真实用户环境。生产 Web 验收使用 build/start，避免开发编译导致的假失败。

若新增独立 API 测试文件，将其加入相关 Vitest 和 ESLint 命令。更广范围的检查按根 `package.json` 与 `Makefile` 的当前入口执行；一次性传输及 parser 变更需确认所有直接消费者类型通过。

## 5. 需求到证据的映射

| 验收 | 主要证据 |
| --- | --- |
| AC-01～03 | workspace picker 真实控件测试；长名称/滚动浏览器截图 |
| AC-04、06、09 | 状态目录传输测试 + 表单跨空间集成测试 |
| AC-05、07、08 | preview API 确认模式测试 + 表单延迟/错误/重试测试 |
| AC-10 | PropertyPicker/StatusPicker 既有测试 + 本表单嵌套焦点集成与浏览器操作 |
| AC-11 | 真实编译 UI 的视口/主题/语言截图与尺寸记录 |
| AC-12 | 现有 personal-work Web/Electron E2E 与恢复/权限业务测试 |

## 6. 本次文档交付状态

- [x] 方案 A 已选择，需求边界已整理。
- [x] 数据前提、组件复用、交互及任务依赖已明确。
- [x] T1～T7 方案 A 研发与最终验收。

此前的智能体选择器优化已完成；它的测试结果不等同于方案 A 的验证结果。

## 7. 实施记录（2026-12-06）

- 已核实基线：`QuickCreateActorPicker` 及其既有测试改动存在；方案 A 尚未实现。工作副本另有 triage 等不相关变更，保留原样。
- 基线记录：`output/personal-work-creation-a-20261206/baseline.patch`、`baseline.json`（HEAD `9392af1bef`）。
- 变更边界沿用 T1～T7：core 修正请求作用域与可选严格预览；views 复用现有组件完成本表单；E2E 更新定位方式并验收。不增加依赖、端点、迁移或全局状态切换。
- 文件所有权：数据代理负责 T1；工作空间组件代理负责 T2；状态/文案代理负责 T3 后接 T4；主会话负责验收环境、E2E、整合与记录。共享表单及 locale 均单一写入方。
- T1～T7：已完成代码、测试、双平台与视觉验收。用户已确认按清单提交到 main 并归档。

## 最终验收（2026-12-06）

Core 94 项、Views 68 项、弹窗行为 7 项和编译 CSS 几何 1 项通过；全仓类型检查与 lint 通过（既有 warnings 保留）；真实后端 4 项、生产 Web/原生 Electron 4 场景通过且无跳过。中英文、深浅色、桌面/窄屏四组视觉与交互通过。

完整证据：`.trellis/tasks/archive/2026-12/12-06-personal-work-creation-a/research/acceptance.md`。最大化 CSS 优化缺陷已修复并补充实际编译回归。真实模型、安装器、升级器未作为本次验收内容。
