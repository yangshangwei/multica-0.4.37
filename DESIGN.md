---
name: Multica
description: AI-native task management and human-agent collaboration workspace built on a quiet four-tier neutral surface system and signal-driven cobalt accents.
colors:
  cobalt-signal: "oklch(0.55 0.16 255)"
  cobalt-signal-hover: "oklch(0.51 0.16 255)"
  cobalt-signal-active: "oklch(0.47 0.16 255)"
  cobalt-ink: "oklch(0.985 0 0)"
  carbon-ink: "oklch(0.21 0.006 285.885)"
  obsidian-text: "oklch(0.141 0.005 285.823)"
  slate-muted: "oklch(0.505 0.016 285.938)"
  faint-mark: "oklch(0.606 0.016 285.938)"
  quiet-shell: "oklch(0.964435 0.001327 286.375)"
  alabaster-canvas: "oklch(0.988087 0 0)"
  pure-surface: "oklch(1 0 0)"
  surface-hover: "oklch(0.967 0.001 286.375)"
  surface-selected: "oklch(0.95 0.002 286.375)"
  hairline-border: "oklch(0.945 0.003 286.32)"
  surface-border: "oklch(0.92 0.004 286.32)"
  control-border: "oklch(0.625 0.004 286.32)"
  focus-ring: "oklch(0.60 0.015 286.067)"
  signal-success: "oklch(0.55 0.16 145)"
  signal-warning: "oklch(0.75 0.16 85)"
  signal-destructive: "oklch(0.577 0.245 27.325)"
  signal-info: "oklch(0.55 0.18 250)"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: "40px"
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: "32px"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "28px"
  title-sm:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: "24px"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
  caption:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
  micro:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "15px"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  gutter: "16px"
  lg: "24px"
  header: "48px"
components:
  button-primary:
    backgroundColor: "{colors.carbon-ink}"
    textColor: "{colors.cobalt-ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  button-brand:
    backgroundColor: "{colors.cobalt-signal}"
    textColor: "{colors.cobalt-ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  button-outline:
    backgroundColor: "{colors.alabaster-canvas}"
    textColor: "{colors.obsidian-text}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.obsidian-text}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  input-field:
    backgroundColor: "transparent"
    textColor: "{colors.obsidian-text}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    height: "32px"
  card-surface:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.obsidian-text}"
    rounded: "{rounded.xl}"
    padding: "16px"
  badge-pill:
    backgroundColor: "{colors.surface-hover}"
    textColor: "{colors.carbon-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "20px"
---

# Design System: Multica

## Overview

**Creative North Star: "The Precision Dispatch Desk"**

Multica 是一个服务于高密度研发协作与人机任务调度的专业工作台。整个视觉体系以克制、精密、安静为第一原则：界面本身退居内容之后，通过四层冷中性表面色调、严格对齐的 48px 顶栏基准与 10 步语义字号建立清晰的信息秩序，让团队成员能够一眼分辨任务归属、执行状态与审批边界。

色彩与纵深在这里都不是装饰，而是高信噪比的工程信号。常规主操作采用沉稳的碳素墨（Carbon Ink），而钴蓝信号（Cobalt Signal）仅在当前激活的筛选、选中状态、未读指示与关键执行态出现，确保用户的注意力始终落在真正需要决策的对象上。系统明确排斥重阴影卡片堆砌、无意义彩色渐变以及炫技式的 AI 装饰特效。

**Key Characteristics:**
- 四层中性表面分级（App Shell → Page Canvas → Surface → Surface Raised），静息态以柔和色调差与 1px 细边区隔层级。
- 严格的 WCAG AA 对比度推导：文字、图标、控件边界与聚焦环均在 OKLCH 空间内按最暗/最亮表面逐一校验。
- 面向高频操作的利落组件手感：紧凑的 32px 默认控件高度、清晰的 3px 聚焦环与细微的 1px 按下微沉反馈。
- 中英文双语原生排版：Inter + 平台中文字体回退链、禁用伪粗体合成（`font-synthesis: style`）与自动中西文间距（`text-autospace`）。

## Colors

整套色彩系统建立在 OKLCH 感知均匀空间之上，以极低彩度的冷灰（hue ≈ 286°）构筑安静的工作底板，仅以单一品牌钴蓝（hue = 255°）与语义状态色承担信号传达，并在浅色/深色主题间保持等价对比度阶梯。

### Primary
- **Cobalt Signal** (`colors.cobalt-signal` / `--brand`)：品牌主信号色，用于当前激活的开关/筛选按钮、未读指示圆点、导航进度条、图表主序列与焦点高亮。在深色模式下提高明度（`oklch(0.65 0.16 255)`）并反转为深色文字（`--brand-foreground`）以保证填充态可读性。
- **Cobalt Signal Hover / Active** (`colors.cobalt-signal-hover`, `colors.cobalt-signal-active`)：品牌填充控件的悬停与按压阶梯，保证交互态文字对比度不受背景透明度干扰。
- **Carbon Ink** (`colors.carbon-ink` / `--primary`)：默认主按钮与高强调中性控件填充色（深色模式下反转为高明度冷白 `oklch(0.92 0.004 286.32)`），让常规提交动作保持冷静而不与 Cobalt Signal 争抢焦点。

### Neutral
- **Quiet Shell** (`colors.quiet-shell` / `--app-shell`, `--sidebar`)：最外层应用外壳与侧边栏底色，比主画布略沉一级，锚定全局导航区域。
- **Alabaster Canvas** (`colors.alabaster-canvas` / `--page-canvas`, `--background`)：列表、看板、详情与对话所在的主工作画布。
- **Pure Surface** (`colors.pure-surface` / `--surface`, `--card`, `--popover`)：有界内容容器（卡片、表格块、浮层）的承载面。
- **Surface Hover / Selected** (`colors.surface-hover`, `colors.surface-selected`)：列表行、分段控件底槽与选中项的静默反馈面。
- **Obsidian Text** (`colors.obsidian-text` / `--foreground`)：主正文与标题墨色。
- **Slate Muted** (`colors.slate-muted` / `--muted-foreground`)：次级文案、时间戳与辅助说明；其明度严格锁定以满足全表面 ≥ 4.5:1（最严苛组合为侧边栏悬停态 4.88:1）。
- **Faint Mark** (`colors.faint-mark` / `--faint-foreground`)：仅用于非文本标记（展开箭头、分隔符、空态大图标、空单元格破折号），严禁用于任何可读文字；明度锁定满足 ≥ 3:1（WCAG 1.4.11）。
- **Hairline Border / Control Border / Focus Ring** (`colors.hairline-border`, `colors.control-border`, `colors.focus-ring`)：分隔线保持极轻存在感，而表单控件边界与聚焦环则强制满足 ≥ 3:1 非文本对比度。

### Semantic & Status
- **Signal Success** (`colors.signal-success` / `--success`)：任务完成、校验通过与在线运行态（文本态配更深墨色 `--success-foreground`）。
- **Signal Warning** (`colors.signal-warning` / `--warning`)：延后提醒、待审批警告与配额提示（文本态配 `--warning-foreground`）。
- **Signal Destructive** (`colors.signal-destructive` / `--destructive`)：删除、驳回、失败与错误校验（浅底按钮配 `--destructive-foreground`）。
- **Signal Info** (`colors.signal-info` / `--info`)：中性系统信息与运行中提示。
- **Skill Category Tones**（`--skill-research` 至 `--skill-other`）：8 个固定色相的技能分类色调，仅限技能图标与侧边栏分类标识使用。

### Named Rules
**The Signal-Not-Paint Rule.** 钴蓝信号（Cobalt Signal）只用于表达激活态、未读信号、关键进度与主图表序列，不得作为大面积背景装饰；常规主按钮默认使用碳素墨（Carbon Ink），确保品牌色始终稀缺且一眼可辨。

**The No-Alpha-Text Rule.** 严禁使用带透明度的文字颜色（如 `text-muted-foreground/50`）制造第三级灰字。可读文字只有 `Obsidian Text` 与 `Slate Muted` 两档；低于 `Slate Muted` 的 `Faint Mark` 仅允许用于图标和分隔符等非文本元素。

## Typography

**Display & Body Font:** `Inter`（配合 `-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"` 平台中文优先回退链，确保中文排在韩文之前以避免韩文汉字字形污染）
**Editorial Accent Serif:** `Source Serif 4`（仅用于引导页等特定叙事标题与斜体强调，不进入常规工具界面）
**Mono Font:** `Geist Mono`（回退 `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`，用于代码、任务编号、日志与命令行）

**Character:** 单一无衬线家族承载全部工具界面的标题、正文与数据标签，依赖精确的 10 步角色字号、固定行高、等宽数字（`tabular-nums`）和禁用伪粗体合成（`font-synthesis: style`）建立利落的中英文阅读节奏。

### Hierarchy
- **Display**（Semibold 600，`36px / 40px`）：空状态核心标题与关键汇总大数字。
- **Headline**（Semibold 600，`24px / 32px`）：独立页面主标题（`--text-display-sm`）。
- **Title**（Semibold 600，`18px / 28px`）：区块主标题与详情标题；另有 `20px / 28px`（`--text-title-lg`）用于弹窗与大卡片标题。
- **Title Small**（Medium 500，`16px / 24px`）：卡片标题与二级小节标题；同时作为移动端可编辑输入框的最小字号以防止 iOS Safari 聚焦缩放。
- **Body**（Regular 400，`14px / 20px`）：界面绝对主力字号（正文、列表标题、按钮、表单输入）；长文阅读与引导说明可使用 `15px / 22px`（`--text-body-lg`），正文栏宽控制在 `65–75ch`。
- **Label**（Medium 500，`13px / 18px`）：紧凑表头、元数据行与小号按钮标签。
- **Caption**（Regular 400，`12px / 16px`）：次级辅助说明、时间戳、筛选胶囊与徽章文字。
- **Micro**（Medium 500，`11px / 15px`）：计数器、角标与超紧凑元数据。

### Named Rules
**The Role-Scale Only Rule.** 产品界面只允许使用上述 10 步语义字号（`micro` 到 `display`），严禁编写任意像素字号（如 `text-[13.5px]`），也禁止在产品界面中使用 `clamp()` 流式缩放标题。

**The Real-Weight CJK Rule.** 全局保持 `font-synthesis: style` 禁止浏览器伪造粗体（避免 PingFang SC 笔画糊团），并启用 `text-autospace: ideograph-alpha ideograph-numeric` 自动插入中西文与数字间 1/4em 呼吸感。

## Layout

Multica 采用经典的高密度**全高主从分栏（Full-Height Master-Detail）**与固定侧栏工作台拓扑：

- **共享页头基准（48px）**：所有页面的主顶栏（`PageHeader`）与工具栏（`PAGE_TOOLBAR`）统一为 `48px`（`h-12`）高、底部 `1px` 分隔线，且共享 `16px` 水平内边距常量（`PAGE_GUTTER = px-4`），确保跨页切换或左右分栏时标题左边缘与顶栏底边严丝合缝对齐。
- **左侧收口，右侧到顶**：在收件箱、列表-详情等双栏视图中，列表来源切换、筛选与工具栏一律收口在左侧列表面板顶部，右侧详情面板直接从页面最顶部（`y = 0`）开始渲染，左右两栏的 `48px` 顶栏在同一水平线上对齐，避免在详情上方堆叠全宽空白 Chrome。
- **可拖拽分栏记忆**：主侧边栏与双栏详情面板支持拖拽调节宽度（`react-resizable-panels`），拖拽态禁用过渡并全局锁定 `ew-resize` 光标，按钮折叠切换使用 `220ms cubic-bezier(0.22, 1, 0.36, 1)` 平滑展开。
- **全局悬浮入口避让**：右下角固定存在 AI 对话启动器（`--chat-launcher-clearance` = `56px`），所有延伸至右下角的底栏、滚动列表或居中浮条必须通过共享工具类（`pe-chat-launcher` / `pb-chat-launcher` / `above-chat-launcher`）主动避让。
- **响应与触控适配**：在紧凑屏（`< 768px` / `lg` 以下）与粗指针设备（`pointer: coarse`）上，双栏结构切为列表/详情单栏钻取，所有可点击控件热区自动扩展至最小 `44px × 44px`（`min-h-11`）。

## Elevation & Depth

本系统采用**色调分层为主、阴影克制（Tonal Layering at Rest）**的纵深策略。静息态下，层级主要依靠四级中性底色差（`Quiet Shell` → `Alabaster Canvas` → `Pure Surface`）与 `1px` 细边框建立，不做大面积弥散投影；明显阴影严格保留给脱离文档流的下拉菜单与窗口级浮层。

### Shadow Vocabulary
- **Surface Shadow** (`box-shadow: 0 1px 2px rgb(15 23 42 / 0.04), 0 1px 1px rgb(15 23 42 / 0.03)`；深色态 `0 1px 2px rgb(0 0 0 / 0.2), 0 1px 1px rgb(0 0 0 / 0.16)`)：仅用于有界卡片（`Card`）的微弱贴纸分离感。
- **Menu Shadow** (`box-shadow: 0 8px 24px rgb(15 23 42 / 0.08), 0 2px 6px rgb(15 23 42 / 0.05)`；深色态 `0 10px 28px rgb(0 0 0 / 0.3), 0 2px 8px rgb(0 0 0 / 0.18)`)：用于紧贴触发器的轻量浮层（Dropdown、ContextMenu、Select、Popover）。
- **Floating Shadow** (`box-shadow: 0 16px 40px rgb(15 23 42 / 0.14), 0 3px 10px rgb(15 23 42 / 0.08)`；深色态 `0 20px 48px rgb(0 0 0 / 0.46), 0 4px 12px rgb(0 0 0 / 0.28)`)：仅用于窗口级模态弹窗（Dialog、AlertDialog、Sheet）。

### Named Rules
**The Tonal-First Rule.** 静息态容器优先用表面底色差与 1px 边框表达层级；只有当元素脱离主平面（菜单或模态浮层）时才升级至 `Menu Shadow` 或 `Floating Shadow`。

## Shapes

系统基于 `--radius: 10px`（`0.625rem`）派生出连续协调的圆角阶梯，呈现柔和而克制的几何轮廓：

- **小型微件与标签**（`6px` / `rounded-sm`）：超小号按钮（`xs`）、分段内嵌徽标与代码行内标记。
- **标准交互控件**（`8px` / `rounded-md`）：默认按钮、输入框、下拉选项、列表选中项与分段切换槽。
- **容器与卡片**（`10px`–`14px` / `rounded-lg`–`rounded-xl`）：卡片（`14px`）、面板与标准弹窗。
- **状态胶囊**（全圆角 `9999px` / `rounded-4xl`）：徽章（`Badge`）、状态丸与用户头像。
- **边框纪律**：结构分隔线一律 `1px`；不使用大于 `1px` 的彩色粗左边框作为卡片或列表项装饰。

## Components

所有基础控件均遵循「利落、克制、带细微触感」的手感原则：紧凑高度、明确悬停/聚焦态、零多余装饰，并统一通过 Base UI 无头原语保障键盘与无障碍语义。

### Buttons
- **Shape:** 温和圆角矩形（默认 `8px` 圆角；`xs`/`sm` 紧凑尺寸同样收口至 `8px` 上限）。默认高度 `32px`（`h-8`），提供 `xs`（`24px`）、`sm`（`28px`）、`lg`（`36px`）及正方形图标尺寸。
- **Primary (`default`):** `Carbon Ink` 背景 + 白色墨色文字，水平内边距 `10px`，用于常规主提交动作。
- **Brand / Active (`brand` & `brandSubtle`):** `Cobalt Signal` 实心填充用于“当前已开启”的激活筛选或切换控件；`brandSubtle`（7% 蓝底 + 28% 蓝边，深色态 12% 底 + 45% 边）用于“此处有活跃状态”的克制提示。
- **Outline / Secondary / Ghost / Destructive:** `outline` 采用 `1px` 细边 + 画布底色；`secondary` 采用微灰填充；`ghost` 静息态透明、悬停显露 `Surface Hover`；`destructive` 采用 10% 柔和红底 + 深红墨色文字。
- **Hover / Focus / Active:** 统一 `3px` 半透明焦点环（`ring-ring/50`），非弹出触发按钮在按压时下沉 `1px`（`active:translate-y-px`）提供利落的机械微反馈。

### Chips / Badges
- **Style:** 全圆角胶囊（`height: 20px`，`padding: 2px 8px`，`12px` Medium 字号），图标锁定 `12px`。
- **Variants:** 提供 `default`（碳素墨）、`secondary`（微灰）、`outline`（细边）、`destructive`（柔红警告）与 `ghost`，严格用于状态、计数与分类元数据。

### Cards / Containers
- **Corner Style:** `14px` 圆角（`rounded-xl`），`overflow-hidden`。
- **Background & Border:** `Pure Surface` 底色 + `1px` `Surface Border` 细边 + 极微 `Surface Shadow`。
- **Internal Padding:** 默认 `16px`（`p-4`、`gap-4`），紧凑态 `12px`（`size="sm"`）；页脚区域（`CardFooter`）使用 `Surface Hover` 70% 微灰底色与 `1px` 顶边自然收底。

### Inputs / Fields
- **Style:** `32px` 高度（`h-8`）、`8px` 圆角、`1px` 满足 3:1 对比度的 `Control Border`、透明底色（深色态 `input-fill/30`），内边距 `4px 10px`。
- **Focus / Error / Disabled:** 聚焦时切换 `Focus Ring` 边框并展开 `3px` 聚焦环；校验错误切换 `Signal Destructive` 边框与柔红光环；禁用态 50% 不透明度并填充 `input-fill/50`。移动端自动抬升至 `16px` 防缩放。

### Navigation & Segmented Controls
- **Sidebar & PageHeader:** 左侧全局导航位于 `Quiet Shell` 底板，激活态使用 `--sidebar-accent` 柔和填充；各主内容区顶部统一以 `48px` `PageHeader` 承接标题、功能指南与全局操作。
- **Segmented Tabs:** 在侧边/窄面板内优先采用 `32px` 高的 `bg-muted` 分段底槽（`3px` 内边距），激活项呈现 `Pure Surface` 浮片 + 轻微阴影；宽阔内容区可使用 `variant="line"` 底部 `2px` 指示线。

## Do's and Don'ts

### Do:
- **Do** 严格遵守 10 步语义字号（`text-micro` 至 `text-display`）与等宽数字（`tabular-nums`）展示所有计数、时间戳与状态指标。
- **Do** 保持全高主从分栏中左右 `48px` 顶栏对齐，将列表控制项收口在左侧面板，避免在详情页上方堆叠全宽空白条。
- **Do** 为所有可交互控件提供完整的 `hover`、`focus-visible`、`active`、`disabled` 状态，并在 `pointer: coarse` 环境下保证 ≥ `44px` 触控热区。
- **Do** 尊重 `prefers-reduced-motion: reduce`，在动效降级时关闭循环扫描、脉冲与位移动画。

### Don't:
- **Don't** 使用带透明度的灰字（如 `text-muted-foreground/60`）或将 `Faint Mark`（`--faint-foreground`）用于任何可读文本。
- **Don't** 用大面积彩色渐变、霓虹外发光或重阴影卡片堆砌作为页面默认骨架，也不要在卡片/列表项上加超过 `1px` 的彩色粗左边框。
- **Don't** 在 `outline` 按钮上通过外部 `className` 硬覆盖品牌色来模拟激活态（会被深色模式与悬停级联覆盖），应直接使用内置 `variant="brand"` 或 `variant="brandSubtle"`。
- **Don't** 在页面右下角放置未避让 `--chat-launcher-clearance` 的底部操作按钮或悬浮工具条。
