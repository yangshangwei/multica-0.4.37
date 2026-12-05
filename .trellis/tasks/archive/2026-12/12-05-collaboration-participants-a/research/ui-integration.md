# 方案 A：页头参与者入口的最小集成设计

只读研究结论；未修改产品代码，未运行验证。目标为选定方案 A：参与者入口位于详情页元数据行、紧邻“当前处理人”，宽屏使用 Popover，窄屏使用底部 Sheet。来源工作区的嵌入式操作弹窗保留其紧凑位置，共用同一份名单内容。

## 推荐：Workflow 增加一个组合插槽，不抽取新控制器

当前只有两个 Workflow 调用方：

- `packages/views/collaboration/collaboration-detail.tsx:196`：完整详情页。
- `packages/views/collaboration/source-bridge.tsx:78`：来源任务操作弹窗，使用 `embedded constrained`，由外层 Dialog 接管关闭、busy 和 draft-dismiss。

`workflow.tsx:81-109` 已集中拥有 `useCollaborationPendingDrafts`、`useMutation`、`submitting` 和 busy；`:133-135` 集中派生锁定状态；`:179-198` 集中输出错误、未知结果和原请求恢复；`:200-212` 统一准备并提交动作。保留这些所有权。

建议精确新增接口：

```tsx
type CollaborationWorkflowProps = {
  // Existing props remain unchanged.
  renderHeader?: (participants: ReactNode) => ReactNode;
};
```

Workflow 内创建且只渲染一次 `participants` 元素；返回结构为：

```tsx
<>
  {renderHeader?.(participants)}
  <section /* existing workflow ref, label and layout */>
    {/* Existing next action, information, discussion and feedback. */}
    {!renderHeader && participants}
    {/* Existing workflow form and dialog. */}
  </section>
  {/* Participant removal confirmation, owned here. */}
</>
```

Detail 把现有标题、复制链接和元数据的 JSX 传给 `renderHeader`；将传入的参与者节点放在元数据 flex 行、紧邻当前处理人。继续由 Detail 拥有标题/状态/处理人布局；不要把这些领域布局复制到 Workflow 内。现有包裹整个顶部的 `<header>` 和后续 Auxiliary 保持在 Detail；插槽回传普通节点，不额外制造嵌套 `<header>`。

SourceAction 不传插槽，名单入口仍位于 Workflow 的紧凑区域。这是支持的嵌入式布局，不保留第二份旧名单实现。`onBusyChange`、`dismissRef`、`initialAction` 和 `embedded` 的原契约不变。

不建议：新 `useWorkflowController`、注册 controls 的 effect、第二份 mutation、共享 Context、向 Detail 上报整套 workflow state，或使用 DOM portal 把按钮塞进标题。它们都为一个布局变更增加状态同步/生命周期边界。

## Participants 的最小动作接口

Participants 继续拥有受保护名单 query、打开状态、当前弹层外形和行菜单。邀请和移除均回调现有 Workflow；新的名单邀请入口只用于完整详情，嵌入式保留原邀请路径，以免替换已经输入的表单：

```tsx
type ParticipantRemovalSelection = {
  name: string;
  handler: boolean;
  draft: CollaborationDraft;
  opener: HTMLElement | null;
};

type ParticipantsProps = {
  scope: CollaborationScope;
  issue: CollaborationIssue;
  locked: boolean;
  onInvite?: (opener: HTMLElement | null) => void;
  onRemove?: (selection: ParticipantRemovalSelection) => void;
};
```

`onInvite` 仅在 `available.includes("invite")` 时传入，调用时再次检查当前 `locked` 和 available，再执行已有 `select("invite", opener)`。邀请沿用 `WorkflowForm` 的 `action === "invite"` 分支、`CollaborationAccountPicker` 和已有目标解析/确认；不在 Popover 内复制选人表单。

移除仍通过 `prepareCollaborationParticipantRemoval`，在用户明确选择移除时捕获唯一 request ID 和观察到的 revision；确认时不得偷偷换成最新 revision 或再生成 request ID。capability、发起人身份、write context、当前 roster revision 和不可移除自己等现有边界继续成立。

如果设计决定仅在参与者入口展示邀请，仅在有 `renderHeader` 的详情布局中从可见 Workflow secondary/More 分组排除 invite；不要从业务 `available` 中移除，否则原表单无法打开。SourceAction 可继续保留其既有动作入口。实施时明确这是展示去重，不改变授权。

## 移除确认：最小反馈契约是共用 owner，不透传状态机

把 `participants.tsx:15,49-66` 当前的选择状态与 AlertDialog 搬到 Workflow。Participants 只回传冻结的移除快照；Workflow 用临时 removalSelection 持有它并在 Popover/Sheet 外渲染确认框，不能替换原有表单 selection。嵌入式取消只清理 removalSelection，保留原表单 key、输入和外层 Dialog；成功才按原 onApplied/dismiss 路径处理。这样无需增加 `status/error/recover` 多个回调或第二套 outcome 类型。

当前 `submit` 会吞掉异常，Participants 又 `.finally(() => setSelection(null))`，导致结果未知时确认框也消失。新契约：

1. 初次确认仍调用同一个 `apply.mutateAsync({ draft, recovery: false })` 和 `submitting` 防重。
2. 成功的 `participant_removed`（含相同原请求的 GET 恢复成功）才关闭移除确认；成功走原有 onApplied/dismiss 并清理移除快照；取消仅清理临时移除选择，尤其不能对嵌入式原表单调用通用 dismiss。
3. 异常、确定拒绝、未知结果保留确认框，显示已有 `feedback`。同一 feedback 同时只呈现在一个位置：移除框打开时由它承载；关闭后由正常 Workflow 承载。不要同时放入名单、表单和页面产生重复 live region。
4. 记录本次 selection 是否已派发；派发后不允许再次点击普通确认重发被冻结的 draft。未知结果只显示原来的“检查原请求结果”GET；已知拒绝可关闭、刷新名单并重新选择，由新的明确动作生成新 request ID。读取请求恢复不得自动 POST。
5. 进行中禁止确认框被 Escape/背景/取消关闭；未知结果的网络请求已经结束后允许关闭，原 key 继续保存在 Core 的 pending drafts，页面恢复入口保持可见。
6. `AlertDialogContent.finalFocus` 使用稳定的参与者主入口；如果入口已消失，回退到当前 Workflow 恢复按钮/section。不要把名单内即将销毁的“移除”行按钮存为最终返回目标。
7. 当前权限丧失时立即移除私密确认内容；服务端/账户/issue 变化沿用原 key 的组件边界卸载，不能因恢复权限自动重开旧弹层。

已有 recovery 按钮逻辑会在 `!selection` 时把 `trigger.current` 改为恢复按钮。新增移除路径必须避免恢复成功关闭弹窗后尝试把焦点还给已卸载的弹窗内按钮：优先保留移除 selection 的稳定主入口，或将移除也纳入统一的 opener 判断。

## Popover → 邀请或移除的焦点和生命周期

复用 `packages/ui/components/ui/popover.tsx` 和 `sheet.tsx`，不修改通用 UI primitive。

- PopoverContent 支持 `anchor`、`finalFocus`、`keepMounted`；源码 `popover.tsx:32-35` 已明确提示：确认框嵌在关闭即卸载的 Popover 内会被一并销毁。本方案用兄弟弹窗消除此依赖，不能只靠 keepMounted 掩盖所有权错误。
- 名单标题可用 `tabIndex={-1}` 接收打开焦点；普通关闭将焦点还给稳定的页头参与者按钮。
- 邀请按钮选择后先记录 pending handoff、关闭名单；名单关闭完成后再调用当前 `onInvite`。向 Workflow 传页头按钮作为 opener，不传 Popover 内按钮。
- 行菜单选移除时，先让 DropdownMenu 的关闭/焦点阶段结束，再关闭名单；名单关闭完成后调用当前 `onRemove`，显示 Workflow 所有的 AlertDialog。两个退出动画不能抢走新弹窗焦点。
- handoff 期间 DropdownMenu/Popover/Sheet 的 `finalFocus` 返回 false，由即将打开的对话框接手；普通关闭仍返回主入口。不要在 click 回调里直接 `focus()` 新弹窗。项目已有 `comment-list.tsx:220-232` 和 `detail-auxiliary.tsx:84-90` 的关闭后交接范例。
- 待交接引用保存动作意图，不长期保存旧权限回调。关闭完成时使用当前 props/capabilities 校验；权限丧失、scope 变化、隐藏容器、断点切换都取消尚未执行的 handoff。

## 窄屏与断点变化

`packages/ui/hooks/use-mobile.ts:3-26` 的 `useIsMobile()` 阈值是 768px，初始渲染返回 false，再在 effect 中同步。名单默认必须关闭，避免 hydration 后自动弹出 Sheet。不要引入新的 viewport hook 或把 `useIsCompact` 的 1024px 阈值误当手机阈值。

正常打开时按当前尺寸选择 Popover 或底部 Sheet；名单是只读浏览面，跨断点时关闭它、取消 pending handoff、返回稳定主入口；下次打开选择新外形。不要同时挂载两份名单 query/交互树，不要在两种 shell 之间搬运正在编辑的表单。

邀请 WorkflowForm 和移除 AlertDialog 是名单 shell 之外的兄弟节点：缩放、断点切换、名单关闭不得改变其 key、卸载输入、取消传输或丢失 pending request。只允许改变弹窗 CSS 尺寸。Sheet 需 `side="bottom"`、禁用最大化、标题和关闭入口固定、名单内部滚动；确认框仍沿用 AlertDialog。

Popover/Sheet/Dialog 都已使用 `useScopedPopup` 和 `usePopupVisibility`。必须沿用这些组件，让隐藏的 Desktop 保留标签页关闭其 portal。不要给整个 Participants 或 Workflow 套 `visible={rosterOpen}`，否则关闭名单会顺带抑制兄弟邀请/确认框。隐藏父页面仍应关闭所有子弹层，并避免重新显示页面时自动恢复打开状态。

页头 Popover 与顶部弹层继续注意 Electron 原生 drag strip：交互内容声明 no-drag；用户鼠标点击验收需实际原生窗口证据，DOM click 不能证明命中原生区域。

## 建议文件责任及实施顺序

| 文件 | 责任 |
| --- | --- |
| `packages/views/collaboration/workflow.tsx` | renderHeader 组合插槽；唯一 apply/locked/pending/recovery owner；邀请回调；移除 selection 和兄弟 AlertDialog；反馈唯一呈现；嵌入式兼容 |
| `packages/views/collaboration/participants.tsx` | 单份名单内容、页头入口、Popover/Sheet、行菜单、受保护 query、关闭后的动作交接；不创建 mutation |
| `packages/views/collaboration/collaboration-detail.tsx` | 将现有标题/元数据 JSX 传入插槽，节点紧邻当前处理人；不复制 Workflow 状态 |
| `packages/views/collaboration/source-bridge.tsx` | 原则上不改产品实现；确认无插槽时继续原来的嵌入式责任链 |
| `packages/views/locales/{en,zh-Hans}/collaboration.json` | 方案 A 文案及移除真实影响；修正已退役执行叙述 |
| `packages/views/collaboration/workflow.test.tsx` | 单 mutation 与冻结 request、邀请复用、移除失败/未知恢复、source embedded 回归 |
| `packages/views/collaboration/collaboration-detail.test.tsx` | 页头当前位置；名单只出现一次；权限/角色摘要不重复 |
| 新 `packages/views/collaboration/participants.test.tsx`（必要时） | 只承载弹层/响应式/焦点 UI 行为，不重复 Core 权限矩阵 |

实施先保护已有 workflow 行为，再加入插槽和布局，最后做弹层交接及移除反馈。实际开发分工以父 implement.md 的 T1→T2→T3 为准；本轮采用 T2 单一负责人集成 Workflow/Detail/Participants，避免共享状态与测试的并行写入冲突。

## 必要验收

- Detail 头部“当前处理人”旁只有一个入口；SourceAction 仍为一个外层 Dialog，原 transfer/edit/status 表单生命周期不变。
- header invite 打开既有表单、既有选人器；取消回到主入口；名单关闭后表单仍存在。
- 移除先确认再 POST，使用打开确认时捕获的 revision；双击只发一次。
- 确认中关闭名单/改变窗口尺寸，不卸载确认或邀请输入；进行中操作仍锁定其它动作。
- 模拟 POST 已提交但响应丢失：保留同一 request ID；关闭/重开页面后只 GET 原请求；无重复 POST。
- 409 确定拒绝保留解释；明确关闭/刷新后重新发起才生成新 key。不要把已拒绝旧 key当作新请求重发。
- roster stale/loading/error、capability 丢失、服务端/账户/issue 切换、Desktop 隐藏标签页均不泄露旧名单或自动重开旧弹层。
- 浏览器键盘证据覆盖菜单 → 名单关闭 → 对话框、Esc、Tab、最终焦点，以及跨 768px 断点；jsdom 不足以验证 Base UI 退出动画的焦点竞争。

现有 `workflow.test.tsx:434-460` 保护中文名单的键盘展开与查看者上下文；`:565-589` 保护移除冻结 revision；`source-bridge.test.tsx:58-139` 保护外层关闭、busy、输入保留、权限丧失。扩展这些真实边界，避免重复实现细节测试。

## 独立规划评审后的补充

临时移除确认不与嵌入式原表单共用互斥 selection：原表单保持挂载和 key，取消只清理临时确认；进行中锁住外层关闭，成功沿用 onApplied/dismiss。完整详情则禁止已有工作流表单打开时新增名单动作。必须在真实 Workflow 回归中证明“已编辑→移除→取消”保留输入，不依赖 source-bridge 的 Workflow mock。最终设计以父 design.md 为准。
