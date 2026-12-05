# 方案 A 技术与交互设计

状态：用户已确认，实施中。对应 `prd.md` R1–R6、AC1–AC10；本设计不构成实现已通过验收的声明，实际证据另见 research/。

## 1. 设计方向与视觉权威

采用已选 A：单栏、本次交付突出、依据紧邻、验收动作位于阅读末端。保留 Multica 的字体、语义色和控件，不引入预览中的独立色板、外层方案切换条或演示对话框。

待验收的阅读拓扑：

```text
任务标题 / 状态 / 处理人 / 参与者 / 更多操作
轻量辅助入口
┌ 本次交付                                待验收 ┐
│ 提交人 · 完整提交时间                         │
│ 结果正文（原始富文本）                         │
│ 判断依据 / 本次依据文件 / 来源评论             │
│ 下一步说明 + 适用的主/次动作 + 操作反馈         │
└─────────────────────────────────────────────┘
未解决讨论参考提示
任务要求（完整） + 文件与参考材料
历史结果与决定（按需展开）
原有 reactions / 评论及补充信息问答
```

其他阶段按 PRD 状态表要求优先；原有信息请求事实、工作草稿入口、恢复提示和知识处理状态均保留。只降低辅助入口的视觉权重，不增加隐藏抽屉层级或丢弃状态提醒。

## 2. 最小组件调整

### 2.1 唯一动作所有者：CollaborationWorkflow

新增可选的已渲染布局回调，命名以实现时的项目习惯为准，接口意图固定为：

```ts
renderLayout?: (slots: {
  workflow: ReactNode;
  deliveryActions: ReactNode;
}) => ReactNode;
```

- `workflow` 是现有 Workflow 所有的顶部待办/辅助动作/信息交换/人员等需要保留的 UI；`deliveryActions` 是同一 owner 生成的当前交付操作区。
- Detail 只安置这些 ReactNode，不接收裸 mutation、selected setter 或权限布尔集合来重新创建动作。
- Workflow 继续唯一拥有 `deriveCollaborationDetailState` 后的 available 分组、锁、select、表单基线、草稿、原请求恢复、丢弃确认、参与者操作和 Dialog。
- 对完整详情始终传同一个回调结构；不能按阶段在“带回调/不带回调”两个组件树之间切换。来源工作空间的 embedded / constrained 调用不传回调，沿用默认组合。
- 移往交付的仅是待验收区相关的现有动作/提示。`complete` 必须 `canAccept`；自行完成不移动成“验收”，信息返回/修复不降级。
- `return_acceptance`、`request_information` 仍通过现有 available 过滤。展示位置改变不放宽 `write_context`、生命周期、角色和能力条件。
- `更多操作` 保持单份；从主区移出的动作不得在顶部再次重复出现。最多一个主按钮、两个次动作。其余菜单继续由 Workflow 构建，避免 Detail 硬编码图中的三个按钮。
- 非验收者显示真实等待提示；如原逻辑允许讨论，复用现有 onDiscuss，不新增验收按钮。

**焦点和反馈边界必须同步调整。** 交付 footer 可能位于旧 Workflow section 之外，旧 `section.current.querySelector('[data-workflow-recovery]')` 不能假定覆盖新位置。保留真实 opener；用显式 ref 指向唯一可见原请求恢复控件和稳定操作区 fallback。打开弹窗时反馈由弹窗承载，关闭后由当前动作区承载，不把同一反馈节点在两个位置同时渲染。菜单关闭、查看讨论、操作未知、权限变化和 trigger 移除分别验证。Dialog / removal confirmation 的生命周期不随布局顺序更换 key。

### 2.2 唯一交付与历史所有者：CollaborationDeliveryPanel

保留现有受保护历史 Query、页链、historyOpen、requestedHistory、consumed、分页上限和 onSubmissionReady。新增可选组合回调：

```ts
renderLayout?: (slots: {
  current: ReactNode;
  history: ReactNode;
}) => ReactNode;
actions?: ReactNode;
```

- `current` 为当前/最近一次交付区与其现有知识状态；适用的 `actions` 插在交付阅读末尾。
- `history` 为历史入口、读状态、摘要与展开内容。Detail 在两者之间插入任务要求。
- 外部 root 改成不误命名的组合容器，仍包住当前记录和历史记录，原 ref 在该容器内查找 `delivery-{submissionId}`。
- 真正的当前交付区独立持有 `id="delivery"`、适当标题/可访问名称。任务要求保留独立 `id="description"`，不放进名为“交付结果”的 region 内。
- 不拆成两份 DeliveryPanel，不在全局 document 查找提交（验收弹窗也渲染该记录），不新建跨组件目标消费状态机。
- 非完整详情默认输出 current → history。`CollaborationSubmissionRecord` 仍是确认表单与历史正文的完整、只读记录渲染器。

### 2.3 Detail 只组合，不复制业务状态

`CollaborationDetail` 继续拥有导航、滚动恢复、信息就绪、评论草稿指针和 auxiliary refs。根据已有 stage 选择显示顺序；如需复用展示映射，可在 Views 添加小型 `detail-presentation.ts`，只决定顺序/标签，不复刻权限或引入新的 workflow 状态机。

完整详情的 DeliveryPanel 始终处于同一 React 父链。`current`、`requirements`、`history` 使用稳定且不含 revision/stage 的兄弟 key。要求始终在 DeliveryPanel 的 renderLayout 内输出：待验收为 current → requirements → history，其余为 requirements → current → history。

**拒绝 CSS order 反排。** DOM、视觉和键盘顺序应一致；也不能用双份 DOM 分别服务桌面和窄屏。

## 3. 阶段、读位与权限更新

- 直接复用 `deriveCollaborationDetailState(issue, viewerId)`；stage 是展示依据，`canAccept`/available 才决定实际动作。完整阶段表见 PRD，不再维护另一套判断。
- 在当前详情身份首次获得可用数据时记录本次阅读顺序，直到该身份卸载或切换。身份至少含 Server、viewer、API scope、issue；不把 revision、stage 或锚点导航 key 放进组件 remount key。
- 这是临时的布局偏好，不保存服务器状态，不进 Zustand/localStorage，不缓存业务权限。刷新会即时更新结果、标题、决定、可用动作和恢复信息，但不在用户读到中间时交换要求和结果的位置。
- 当前交付消失、任务完成或返回修改后，记录身份/标题及动作立即纠正；当前访问的两个区域位置可保持，新的访问按新 stage 排列。
- 若当前访问由执行态进入待验收，正式交付在既定位置更新；不额外自动跳转。显式提交/评论/信息锚点仍按原导航意图展开定位。
- `isScopeResume`、`isHistoryTraversal`、通知 `returnRestorationKey` 沿用既有读位恢复语义，不借布局改变回放已消费锚点。等待信息区和新布局稳定后才交给既有恢复流程。
- 页面级访问撤销仍移除私有内容；再次取得权限是新的可读内容生命周期，不能借布局标志恢复被撤销数据。

## 4. 交付呈现

### 身份与局部状态

- 有 current：使用“本次交付”；其可用性、未决定/待补信息等文案结合当前事实，不能只因任务名叫“审核中”而标为可验收。
- 只有 latest：使用“最近一次交付”；保留真实决定，必要时提示所属上一轮；本轮 working/reopened 不能借旧 accepted 标记完成。
- 缺少 delivery 投影、无提交、legacy/unavailable 分开处理，复用现有安全提示。
- 原始依据为空字符串、null 的区别以及依据文件权限和缺失反馈不改变。

### 排版

- 主要区域使用现有 surface/border/radius；正文与其他区域通过层级和间距区分。
- 区标题约为现有 `text-title` / `text-title-sm`，元信息 `text-caption`，结果使用现有 body/body-lg 等角色字号，依据使用 body。以长文可读为约束，不把整个 RichContent 强制加粗成短摘要。
- 保留 `RichContent resourcePolicy="restricted"`、Markdown 段落、列表、表格和代码，正文最大阅读宽度沿用约 75ch。
- 元信息保留 dl/time 语义，日期按 useLocale，完整时间可访问；长名自然换行。
- 现有依据文件、来源评论、决定和知识状态只有真实存在时才显示。零依据文件不伪装成数据错误，也不从普通附件拼证据。
- 限定样式在主交付容器，不能意外放大验收弹窗/历史记录内同一 SubmissionRecord。

## 5. 历史的按需状态与摘要

### 可判定性

`has_history` 指存在交付记录，并非“更早记录数”。不新增 endpoint，不为美观在进入页面时预读。

| 观察 | 呈现 |
|---|---|
| 无历史投影 / 读取能力不确定 | 既有不可用语义，不填 0 |
| has_history=false | 不构造空的可点击历史控件；按既有事实省略无意义区块 |
| has_history=true，未读 | 一行“查看历史结果与决定”及展开箭头 |
| 初次加载 | 就地 loading，当前交付继续可读 |
| 读取错误 | 错误与重试，不输出“暂无更早” |
| 已读当前页没有 prior，但 hasNextPage=true | 保留继续读取，不宣称空 |
| 成功读完且当前有效观察 prior=0 | 一行“暂无更早的结果”，不保留展开空面板 |
| prior>0 | 紧凑记录摘要；展开该次结果、依据、文件及决定 |
| revision/identity 更新使空态观察过期 | 恢复未知；关闭态不自动重读 |

历史响应没有 revision。需要把“空态已确认”的展示凭据关联到同一身份、读取开始/结束的观察 revision 以及成功数据更新时间；跨 revision 完成的读取不能确认为当前无历史。不要为这个凭据复制页数据或添加持久 store。具体小型实现由 W4 在既有 Query observer 生命周期内完成，并测试缓存成功数据不能把新 revision 误判为空。

**空态替换的焦点承接：**历史区域始终保留具名、可程序聚焦的稳定标题/状态节点（`tabIndex={-1}`）。读取确认空态并替换展开控件时，仅当该控件仍是当前焦点，才将焦点以 `preventScroll` 交给该稳定节点；用户已移到其他位置则不得抢焦点。空态可使用温和的状态播报，不留下禁用的装饰按钮。针对异步读取结束的这个转换，在现有 Panel 测试中验证焦点承接与不抢焦点两条路径。

### 展开与定位

- 每条 prior 摘要用真实 author / created_at / decision.kind；无决定要明确“未记录决定”，不推测结果。仅当前加载的 ID 用作稳定 key。
- 展开后复用 `CollaborationSubmissionRecord`。历史容器先展开，再按精确 ID 打开条目，最后调用同一现有 onSubmissionReady。
- Query 依然由 Panel 单处持有；查找仍在该组合 root 内，避免弹窗重复 ID 导致误选。
- 保留既有最多 10 页的自动寻找边界，手动继续仍可用；自动下一页遇错应停止并显示重试，不能在 error 后循环请求。此为待验证的回归风险，不能在实施前宣称已有缺陷被证实。
- 不用 0、版本号、计数或“共 x 次”装饰未知历史。

## 6. 响应式与辅助功能

- 采用详情实际容器宽度，复用现有 container query 习惯；不能只看全窗口 viewport。
- 桌面 actions 横排，窄容器换行；主按钮在窄屏清楚可达，粗指针目标至少 44px。按钮名称自然换行，不能截断关键动作。
- 主要区域无固定高度或内部竖向阅读滚动；代码/表格可保留其内部横向滚动。
- 状态文字与图形共用，不靠颜色传达；用既有语义 token 支持亮暗主题。普通文字对比度至少 4.5:1。
- 保留可见 focus ring、语义标题、可访问展开/收起状态、弹窗初始和返回焦点。显示顺序与辅助技术读取一致。

## 7. 分层、变更面与兼容

主要改动：`packages/views/collaboration/collaboration-detail.tsx`、`workflow.tsx`、`delivery-panel.tsx`、可能的小型纯展示 helper、两种 locale 与相关测试。Web / Desktop 通过共享包获得一致效果。

- Core 派生状态、API/schema/query keys、请求恢复及 Server 不应改动。若实现发现必须改协议，先回到规划并说明必要性，不能以样式任务扩成跨层迁移。
- `packages/ui` 只复用现有 primitives/tokens；不新增业务组件到 UI 包。
- 更新 `.trellis/spec/views/frontend/collaboration-detail.md`：现行 :158 “主操作在正文前”和 :169 “始终要求优先”替换为已选 A 的阶段化及当前访问稳定规则；补上单 owner 槽位、历史空态及相应测试契约。规划阶段不提前改正式规范。
- 不变更路由、深链接参数或资源标识，不迁移数据，不新增依赖，不影响 embedded 来源操作表单。

## 8. 取舍与回退

| 选择 | 理由 / 被拒绝的替代 |
|---|---|
| 两个既有 owner 的已渲染槽位 | 复用已有 renderHeader 思路；拒绝复制 Workflow、提新全局控制器、Context 或 portal target |
| Panel 保持查询和目标消费 | 允许要求插入 current/history 之间；拒绝拆两个查询 owner 后再建立跨组件焦点协议 |
| 当前访问布局固定、业务事实实时 | 避免后台变更突然换位；拒绝持久化服务器状态或为了布局冻结权限 |
| 历史未知保留轻入口 | 尊重数据边界和按需查询；拒绝新增预读/API 只为初屏显示“无历史” |
| 保留完整原文 | 用户需要核对原始交付；拒绝自动摘录/验收清单等新增产品语义 |

回退以本任务提交为单位：去掉完整详情的 renderLayout 接入，恢复原组合；同步回退本次 locale/规范改动。无数据回滚。保留已验证的原请求恢复和焦点修正，不清除用户草稿或历史数据。
