# 弹出框最大化与长文本输入审计

日期：2026-12-03。方法：impeccable audit。仅审计，未创建 Trellis 任务，未修改产品代码，未提交业务表单。

## 结论

当前弹框的尺寸与展开行为不统一，尚未满足“弹出框都支持最大化”的目标。普通任务、协作任务的创建窗口已经有展开按钮，但展开宽度仍约 896px；协作后续动作、个人执行任务、智能体创建等长文本窗口没有同等能力。另有窗口放大后输入区仍限高的情况。

应统一两件事：弹框可最大化/还原；长文本编辑区能实际使用释放出的空间。保留短表单的紧凑默认尺寸，同时提供统一能力。

## 范围与证据边界

- 源码盘点覆盖 Web/Electron 共用的 `packages/views` 与 `packages/ui`。文本扫描找到 107 个文件中的 88 个 DialogContent、55 个 AlertDialogContent、5 个 SheetContent 使用点。这是组件使用点统计，不是 148 个独立业务弹窗，也不包含所有自定义浮层。
- 重点检查协作任务、普通任务、项目、小队、智能体、自动化、技能、MCP、分拣台和设置中的长文本表单。
- 在当前运行的 Electron 开发应用中，检查了协作创建的普通/展开态、普通任务智能体创建的普通/展开态，以及“记录结果并完成”窗口。截图窗口约 1920×1002；两个创建窗口展开后约 896px 宽，结果窗口约 672px 宽、完成说明初始约 112px 高，与源码约束一致。
- 没有提交任务、修改描述或发送内容。运行时抽查完成后返回原协作任务。
- 本报告没有覆盖原生 iOS/Android UI；没有做完整键盘、屏幕阅读器、移动软键盘、深浅主题矩阵或性能基准测试。未实测的溢出场景标为源码推断。
- 下文 px 换算以 16px 根字号为前提；布局类是可复查的原始证据。

## 实现一致性判定与评分

**未通过本次目标的一致性要求。** 通用 Dialog/Sheet 只提供关闭能力，放大逻辑散落在业务组件中；“展开”分别代表 896px、1152px、接近全视口或仅解除某段文字限高。用户不能形成稳定预期。

| 维度 | 暂定分数 | 证据与限制 |
| --- | --- | --- |
| 可访问性 | 3/4 | 使用 Base UI，多个入口有焦点恢复和动态按钮标签；小队说明字段缺少明确标签关联。未作 WCAG 合规认证。 |
| 性能 | 3/4 | 抽查打开/展开操作可用，未观察到阻塞；创建任务保留同一弹窗外壳。未跑基准，分数仅反映本次有限检查。 |
| 主题 | 3/4 | 目标组件普遍使用语义颜色和表面令牌；未完整实测深浅主题对比度。 |
| 响应式与空间利用 | 2/4 | 大屏仍限宽、编辑器固定高度、部分长表单缺视口高度保护。 |
| 实现一致性 | 2/4 | 最大化能力缺少公共约定；各业务自行覆盖尺寸，还有断点覆盖冲突。 |
| 合计 | **13/20** | **暂定：需要明显改进；不是全系统质量认证。** |

impeccable 静态检测器已对公共弹框/输入组件、任务创建、协作以及重点智能体/自动化/快捷操作/技能文件执行一次，结果为 `[]`。本次运行没有机器规则命中，不能据此判定最大化和长文本体验合格；以下问题来自源码核对及桌面抽查。无检测器误报需要纳入。

## 按优先级排列的发现

合并同类问题后共 10 项：P0 0 项、P1 3 项、P2 7 项、P3 0 项。P1 表示优先处理的使用困难或溢出风险；未观察到已验证的任务完全阻断。

### 1. [P1] 协作后续动作没有最大化，长文本会挤占操作空间

- 类别：响应式、实现一致性。
- 位置：[workflow.tsx:259](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/workflow.tsx:259)、[source-bridge.tsx:59](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/source-bridge.tsx:59)。
- 现状：编辑、转交、补充信息、提交验收、退回、完成等共用的窗口无最大化。长文类宽度上限 `sm:max-w-2xl`，最大高度 `90dvh`，整个窗口滚动。默认 Textarea 最小高度 64px；成果字段 112px、依据字段 96px。操作按钮位于同一滚动区域末尾。
- 影响：录入较长的交付说明、验收依据时，无法扩大工作区；正文增长后需要反复滚动寻找提交按钮。桌面抽查“记录结果并完成”确认无放大按钮，初始完成说明约 112px。
- 建议：两个入口共用同一放大能力；固定标题与操作区，正文独立滚动；主要说明输入区默认至少约 240–320px，并在最大化时随剩余高度增长。
- 建议命令：`$impeccable adapt`、`$impeccable layout`。

### 2. [P1] 项目窗口可以放大，描述区域却仍只有 160px

- 类别：响应式、实现一致性。
- 位置：[create-project.tsx:546](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/modals/create-project.tsx:546)。
- 现状：描述容器默认 `h-20`（80px），展开后 `h-40`（160px），内部滚动；外层正文也可滚动。
- 影响：用户按了放大，写长项目说明仍只能看很小一段，还会遇到内外两层滚动。
- 建议：展开后让编辑区优先占据剩余空间；常规态也提高最低高度，避免固定 80/160px；尽量保留一个主要滚动区。
- 建议命令：`$impeccable layout`。

### 3. [P1] 快捷操作提示词缺少视口高度保护

- 类别：响应式。
- 位置：[quick-actions-tab.tsx:491](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/settings/components/quick-actions-tab.tsx:491)，正文 502 行，提示词输入 575 行；共享 [textarea.tsx:10](/Volumes/artisan/code/2026/multica-0.4.37/packages/ui/components/ui/textarea.tsx:10)。
- 现状：窗口只有 `sm:max-w-lg`，没有最大高度；正文没有滚动容器。Textarea 使用 `field-sizing-content`，提示词没有高度或长度上限。
- 影响：在支持该 CSS 的环境里，长内容会持续撑高文本域；低高度窗口或较长提示词有使居中窗口和操作区超出视口的风险。此项是源码可推导的风险，未在当前运行环境输入长文复现。
- 建议：先补动态视口高度上限、固定操作区及正文滚动，再接入最大化。标签描述窗口也应检查同类结构。
- 建议命令：`$impeccable harden`、`$impeccable adapt`。

### 4. [P2] 已有展开按钮的窗口，展开规格仍不一致

- 类别：响应式、实现一致性。
- 位置：[create-issue.tsx:1511](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/modals/create-issue.tsx:1511)、[creation-form.tsx:82](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/creation-form.tsx:82)、[autopilot-dialog.tsx:468](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/autopilots/components/autopilot-dialog.tsx:468)。
- 现状：普通任务手动/智能体创建共用展开逻辑，宽度最大 56rem（896px），高度约 5/6 且上限 85dvh。协作创建展开后高接近全视口，宽仍 56rem。自动化展开最大 72rem（1152px）。
- 影响：这些按钮确实能“放大”，但不满足本次“最大化利用可用窗口”的目标；尤其普通任务和协作创建在 1920px 宽窗口中只使用不到一半宽度。
- 建议：统一最大化为可用视口减安全边距；阅读正文可以保留舒适行宽，但表格、配置、编辑区域应能使用更多空间。
- 建议命令：`$impeccable adapt`。

### 5. [P2] 智能体长指令展开后仍限制在 320px

- 类别：响应式、实现一致性。
- 位置：[create-agent-dialog.tsx:298](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/agents/components/create-agent-dialog.tsx:298)、[instructions-editor.tsx:109](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/agents/components/instructions-editor.tsx:109)。
- 现状：创建/复制智能体窗口无最大化，宽度最多约 672px、最大高度 85vh；指令展开后编辑区仍 `min-h-[160px] max-h-[320px] overflow-y-auto`，外层表单也滚动。描述允许 255 字，却仍使用单行 Input。
- 影响：编写长提示词、检查分段规则时频繁滚动，单行描述也不便于回看。
- 建议：增加弹框最大化，让指令区随之增长；描述改为多行。智能体详情指令已有 `min-h-96 resize-y`，可参考其长文体验。
- 建议命令：`$impeccable layout`、`$impeccable adapt`。

### 6. [P2] 小队职责说明既不能放大，也不能拖高

- 类别：响应式、可访问性。
- 位置：[squad-detail-page.tsx:879](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/squads/components/squad-detail-page.tsx:879)，输入 929–943 行。
- 现状：窗口上限约 512px；原生 textarea `rows={6}` 且 `resize-none`。字段仅有占位符，没有显式 label/aria-label/aria-labelledby 关联。
- 影响：长职责说明局限在小框内；字段填入内容后，缺少稳定的字段标签。
- 建议：接入最大化，允许纵向调整或随容器增长；补稳定标签关联。标签建议与 WCAG 3.3.2 的方向一致，但本报告不宣称完成读屏合规测试。
- 建议命令：`$impeccable harden`、`$impeccable layout`。

### 7. [P2] 个人执行与协作互转的三个窗口缺少展开

- 类别：响应式、实现一致性。
- 位置：[personal-work-issue.tsx:79](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/personal-work-issue.tsx:79)、[personal-work-source.tsx:54](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/personal-work-source.tsx:54)、[personal-work-revision.tsx:32](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/personal-work-revision.tsx:32)。
- 现状：创建个人执行任务、带回成果上限约 672px；退回意见合并预览约 576px。摘录、成果、依据使用默认最低高度输入框。
- 影响：多段材料核对、成果整理、原稿与新意见比较缺少工作空间。
- 建议：统一最大化；主要长文区提高最低高度，宽屏下可为比较内容提供并排视图。
- 建议命令：`$impeccable adapt`、`$impeccable layout`。

### 8. [P2] 协作资料抽屉和内容预览无法横向扩展

- 类别：响应式。
- 位置：[detail-auxiliary.tsx:91](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/detail-auxiliary.tsx:91)、[memory-panel.tsx:207](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/memory-panel.tsx:207)、[attachment-panel.tsx:47](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/collaboration/attachment-panel.tsx:47)。
- 现状：资料抽屉全高、上限 44rem（704px），只有关闭按钮；记忆历史、附件预览也无最大化。
- 影响：上下文、知识候选、历史内容和文件等长材料局限在侧边区域中。
- 建议：抽屉增加扩展到全宽/还原；保留现有固定头部、正文独立滚动和当前面板状态。
- 建议命令：`$impeccable adapt`。

### 9. [P2] 其他长文窗口也应纳入统一覆盖

- 类别：响应式、实现一致性。
- [技能创建与模板编辑](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/skills/components/create-skill-dialog.tsx:881)：普通态最大约 448px，模板态约 896px，均无最大化。普通描述禁止手动调整大小。
- [MCP JSON 配置](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/agents/components/tabs/mcp-server-dialog.tsx:406)：最大约 672px、88vh；JSON 区最小 288px但禁止拖动，无最大化。
- [分拣台创建](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/triage/triage-create-dialog.tsx:329)：最大约 672px，描述最小 128px；无最大化。
- [分拣台处理](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/triage/triage-action-dialog.tsx:238)及[批量处理](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/triage/triage-batch-dialog.tsx:141)：最大约 576px，说明可达 2000 字，使用默认最低 64px 的 Textarea；无最大化。
- [自定义运行环境](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/runtimes/components/runtime-profiles-dialog.tsx:114)：创建/编辑最大约 672px，管理约 768px，无最大化。
- 影响：同为输入大段文字，不同入口可用空间差异明显。
- 建议：统一接入弹框尺寸能力，逐个确认主要编辑区能随之扩展，不能只改外壳宽度。
- 建议命令：`$impeccable adapt`、`$impeccable layout`。

### 10. [P2] 公共弹框尺寸依赖逐处覆盖，已有断点冲突

- 类别：实现一致性、响应式。
- 位置：[dialog.tsx:46](/Volumes/artisan/code/2026/multica-0.4.37/packages/ui/components/ui/dialog.tsx:46)、[issue-detail.tsx:2686](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/issue-detail.tsx:2686)。
- 现状：公共弹框默认 `sm:max-w-sm`，未提供最大化接口或通用高度保护。任务元数据窗口写 `max-w-2xl`，未覆盖桌面断点上的 `sm:max-w-sm`。[issue-usage-dialog.tsx:95](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/issue-usage-dialog.tsx:95) 已记录并绕过同类冲突。
- 影响：声明的大尺寸不一定生效，正文或表格被意外压窄；尺寸逻辑分散，容易漏掉不同入口。
- 建议：公共 Dialog/Sheet 提供一致的尺寸、最大化、还原和标题操作区约定，业务负责内容布局；检查只写无断点 `max-w-*` 的调用点。
- 建议命令：`$impeccable harden`、`$impeccable adapt`。

## 已有优点与可复用实现

1. [来源上下文查看器](/Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/source-context-viewer.tsx:203) 已有接近全视口最大化：高 `100dvh - 2rem`、宽为可用宽度减 `2rem`；动态按钮标签、aria-pressed、减少动画适配都具备，是最直接的参考。
2. 协作创建已有固定操作栏、正文独立滚动、描述填满剩余高度、粗指针 44px 控件。需要扩展其宽度规则，而不是从头重做。
3. 普通任务手动/智能体创建共享同一个弹窗外壳，尺寸切换不需要重建整套弹窗。
4. 协作记忆输入已有最小 192px；部分确认表单已经固定头尾并允许纵向调整。
5. 共享 Textarea 使用 `field-sizing-content`，因此不能把其中的 `rows=3/5/7` 直接认定为固定三/五/七行。需要同时检查 min/max-height、父容器和实际浏览器支持。

## 关联输入区：后续应一起验收

这几项不是新的 P1 缺陷，但与“长文本写作空间”有关：普通任务评论在吸底模式限高 40vh；聊天输入采用容器 50% 与 384px 双上限；协作评论最小 112px且没有独立写作模式。它们有保持对话可见的理由，不宜简单移除所有上限。可考虑提供独立“展开编辑”，并保留内容、选区、附件、焦点和草稿。

## 建议的统一验收标准

- 所有业务弹框/抽屉具备一致的最大化与还原能力，默认尺寸继续按内容选择；删除确认、重命名等短操作保留紧凑默认。
- 桌面最大化使用窗口可用区域，四周保留约 12–24px 安全边距；Electron 顶部按钮必须可点，不能落入拖动区域。小屏按动态视口和软键盘可用高度处理。
- 主要长文本编辑器常规态建议最低约 240–320px；最大化后随剩余空间伸展。短备注可以更小，但必须有放大编辑途径。
- 标题、关闭/还原、主提交按钮保持可见；正文只有一个主要滚动区，嵌套滚动仅在独立列表或代码区域确有必要时保留。
- 最大化/还原不重建编辑器，不丢草稿、附件、选区、撤销历史或当前面板。关闭、Esc、嵌套选择器和焦点返回保持既有约定。
- 操作按钮有明确名称和状态，触摸目标满足项目 44px 约定；动画尊重减少动态效果偏好。
- 用短内容、5000 字中文、多段列表、长 URL、代码块、附件及错误提示验证普通/最大化两态，覆盖窄屏、低高度窗口与常用桌面尺寸。

## 推荐执行顺序

1. `$impeccable harden`：先补快捷操作等窗口的溢出保护、稳定标签与尺寸覆盖问题。
2. `$impeccable adapt`：统一公共最大化能力，优先覆盖协作后续动作、普通/协作创建、个人执行互转。
3. `$impeccable layout`：处理项目描述、智能体指令、小队说明及其他长文编辑器，确保最大化后内容确实变大。
4. `$impeccable audit`：按上述验收场景复查覆盖与回归。
5. `$impeccable polish`：最后统一按钮位置、间距、提示语与过渡。

本轮仅输出审计结果，不实施上述调整。可按优先级分批处理，也可作为一次统一弹框改进的范围清单。
