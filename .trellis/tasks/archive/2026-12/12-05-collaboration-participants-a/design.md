# 方案 A：交互与技术设计

状态：用户已于 2026-12-05 明确批准，正在实施。需求唯一来源为同目录 `prd.md`；研究依据见 `research/ui-integration.md` 和 `research/verification-plan.md`。

## 1. 最小改动边界

当前缺口是名单占据主文档流、人员管理入口分散、部分操作文案及反馈不准确。行为所有者已经存在于 `CollaborationWorkflow`，因此只改变组合位置、展示容器和必要的确认反馈，不抽取通用工作流引擎。

主要修改范围：`packages/views/collaboration/{participants,workflow,collaboration-detail}.tsx`、对应测试和中英文 collaboration locale。必要时在同目录拆出名单内容组件，但优先文件内复用，不新增 Core 状态仓库、Context 或第二套 mutation。Core/API/Server 原则上只读；若实现发现必须改变授权或协议，应返回本设计重新评审。

## 2. 视觉与交互规格

### 页头入口

- 在现有“状态 / 当前处理人 / 截止日期”元信息布局中，把参与者入口紧接当前处理人；有截止日期时将其排在参与者之后。保留自然换行。
- 初始：Users 图标 + “参与者” + chevron；没有真实名单时不绘制假头像，也不显示 0。
- 当前版本的成功快照可用后：最多两个真实头像/缩写 + “参与者” + 人数 + chevron。人数解释为最近确认的未撤销参与关系数；tooltip/无障碍名称明确“打开以刷新名单”。不增加在线点或活动人数。
- 按钮无障碍名称保持稳定的“参与者 / Participants”；人数与快照说明通过 `aria-describedby` 暴露，不把数字拼进定位名称。已有测试可以保留稳定入口查找，行菜单选择则需更新。
- 展开态和 hover 同时存在时，文字/边框仍能辨识展开状态；不依赖颜色一个维度。
- 采用已有角色字号 token；入口常规高度约 36px，粗指针最小 44px。页头复制链接及主操作位置不因本任务重新设计。

### 桌面浮层

- 使用现有 Popover，位于入口下方、末端对齐，间距约 8px，目标宽度 400px；宽度不超过 `100vw - 32px`，保留 primitive 的碰撞避让。真实 1360px 分栏详情验收发现起始边对齐会遮住右侧主操作，末端对齐满足 AC-02 且无需新增位置测量状态。
- 标题、关闭、可访问的刷新按钮在固定顶部；中间名单独立滚动；底部为默认折叠的“我的主要权限”和有权限时显示的“添加参与者”。
- 总高不超过约 520px 或可用视口高度；不得超过实际可用高度。20 人样例用普通滚动验证，不添加分页/虚拟化。
- 一行一个账号：36px 头像；姓名与“你”；下行职责标签及外部/不可用说明；最右为该账号的更多操作。名字可换行，操作按钮不被挤出。
- 按返回名单真实内容展示。建议排序为当前处理人、不同的发起人、其余保留服务器顺序；任何人只展示一次，不合成缺失账号。当前能力与职责不一致时以能力约束动作。
- 外部身份不与发起人/处理人做成可切换选项。缺少真实头像时仅使用姓名缩写或通用账号图标。
- 使用现有语义色、阴影、圆角和组件；HTML 概念稿的硬编码颜色不进入产品。

### 窄屏底部面板

- 复用 `useIsMobile()`，断点 768px；使用现有 `Sheet side="bottom"`，关闭最大化控件，提供本地化关闭按钮。默认最大高约 `80dvh`，安全区和键盘出现时仍可到达操作。
- 内容与桌面是同一个名单实现，同一时刻只挂载一个交互容器。无拖拽关闭要求，去掉会暗示未实现手势的装饰拖拽条。
- 弹层内列表滚动，标题/关闭/添加入口不被长名单推出可达范围。所有触控动作最小 44px。
- 跨断点时关闭没有输入的名单、取消未执行的 UI 交接并回到稳定入口；下次打开采用新容器。已经打开的邀请或移除确认作为独立弹窗保留，不能因断点切换清空或重发。

## 3. 组件组合和所有权

```mermaid
flowchart TD
  D[CollaborationDetail 提供页头布局] --> W[CollaborationWorkflow 唯一动作所有者]
  W --> H[renderHeader participants 插槽]
  H --> P[参与者入口及名单]
  P --> Q[现有 scoped Query]
  P -->|邀请| F[既有 WorkflowForm / AccountPicker]
  P -->|冻结移除选择| R[Workflow 的移除确认]
  F --> M[既有 mutation / 原请求恢复]
  R --> M
```

`CollaborationWorkflow` 增加窄接口：

```tsx
renderHeader?: (participants: ReactNode) => ReactNode;
```

Workflow 创建唯一的 Participants 节点，从原有 action derivation / locked / mutation 得到可用回调。它在自己现有 `<section>` 之前渲染可选页头插槽；有插槽时不再在 section 下方渲染名单节点。Detail 将现有标题、复制链接及元信息 JSX 放入该回调，在当前处理人后插入节点。外层详情 header、辅助工具栏、正文顺序及锚点保持。

未传插槽的嵌入式 SourceAction 保留现有紧凑位置，使用同一名单内容和动作回调；可通过明确的 presentation 属性保留原位 disclosure。该分支是现有嵌入式表面的布局，不是复制一份旧实现。`source-bridge.tsx` 原则上不改产品逻辑，但其 busy/dismiss/onApplied 契约必须回归。

Participants 接受窄动作接口，不再持有移除请求提交函数或移除确认状态：

```tsx
onInvite?: (opener: HTMLElement | null) => void;
onRemove?: (selection: {
  name: string;
  handler: boolean;
  draft: CollaborationDraft;
  opener: HTMLElement | null;
}) => void;
```

- Participants 拥有名单 open/menu/permission disclosure 与 UI 交接意图；Query 继续拥有 server data。
- Workflow 拥有当前表单选择、临时移除确认快照、冻结的 draft、提交、锁、错误和原请求恢复。保留原有表单 `selection`，另持有仅供移除确认使用的临时 `removalSelection`；这是同一个工作流内的确认状态，不是第二个 mutation/请求 owner。
- 完整详情禁止已有工作流表单打开时再进入名单操作，邀请和移除确认不同时激活。嵌入式 SourceAction 本来就有已经打开的编辑/转交/状态表单，必须保留其组件和 key；移除确认临时覆盖它，取消只清理 `removalSelection`，不调用通用 `dismiss/onDismiss`。成功仍按既有 `onApplied → dismiss` 关闭来源快捷操作。该差异由明确的 `embedded` 契约控制。
- 新的名单内添加入口仅用于完整详情的方案 A；嵌入式名单不增加会替换已编辑表单的新邀请入口，原工作流已有邀请路径保持。
- 不用 `onControls` effect 把回调镜像到父组件，不用 DOM portal 把完整业务组件硬搬到页头，不抽出覆盖整个工作流的新 controller/context。
- 新事实派生如确需复用，先寻找现有 Core helper；仅用于展示的拼装留在 Views。不要把完整动作矩阵重复实现到摘要中。

## 4. 数据状态

沿用 `collaborationParticipantsOptions(client, scope, issue.id)` 和受保护读取。`enabled` 取决于名单是否打开及当前允许读取；不因头像摘要新增提前读取。

| 状态 | 入口摘要 | 面板 | 管理动作 |
| --- | --- | --- | --- |
| 从未成功加载 | 仅图标/文字 | 首次打开显示骨架和 loading status | 禁用 |
| 成功且版本相符 | 最多两个头像、最近确认人数 | 完整名单 | 仍逐项检查能力和锁 |
| 正在重新读取 | 隐藏数字/头像，保留稳定入口 | 保留旧行并明确“正在刷新” | 禁用旧名单写入 |
| 刷新失败 | 隐藏数字/头像 | 旧行如仍有合法读取权则标为上次读取结果；显示重试 | 禁用，直至刷新成功 |
| 版本不一致 | 不宣称当前人数 | 旧版本提示、同步刷新 | 禁用 |
| 成功空数组 | 可显示真实 0 | 明确空名单；有权限时仍能添加 | 按真实规则 |
| 权威失权 | 隐藏名单及其摘要 | 关闭并遵守现有 denied 分支 | 无操作 |

`staleTime: 0` 意味着 Query 的 `isStale` 在成功后也可以为 true，不能用它判定业务旧版本。版本一致性、读取错误、进行中的 refetch 和当前作用域共同决定展示；折叠后的数字只是最近成功快照，不承诺后台实时人数。缓存无效化不引入新的本地镜像；打开时验证并刷新，任务 revision 已变化时立即抑制旧摘要。

刷新保留当前“同步任务 + 子查询”的行为，使 capability、处理人及名单 revision 对齐。不得缩减成只刷新 roster 后照旧 issue 版本写入。

## 5. 弹层交接、确认与恢复

### 添加

完整详情的合法性来自 Workflow 当前的 `available.includes("invite")`、locked 和没有其他活动工作流表单。点击底部添加后，记录稳定页头按钮作为返回焦点；关闭名单，待 Base UI 的关闭完成事件再调用既有 `select("invite", opener)`。不使用任意毫秒 timeout。原“更多操作”里的添加继续进入相同流程，不制造第二个后台路径。嵌入式 SourceAction 不增加名单添加入口。

### 移除

1. 行内菜单只向合法目标提供移除。用户选择后调用既有 `prepareCollaborationParticipantRemoval`，冻结 requestId、revision、账号目标及说明所需姓名/处理人事实。
2. 关闭行菜单及名单，然后交给 Workflow 打开 sibling AlertDialog。确认框的生命周期独立于 Popover/Sheet，不依靠保留一个隐藏 popup 来托住业务弹窗。
3. 初始焦点落在取消；明确说明撤销参与关系、当前处理人移除时责任回发起人、来源工作空间可能独立保留读/讨论权限。
4. 提交中显示本地状态，禁用重复确认，遵守现有 busy 关闭策略；不乐观删除账号。
5. 仅确认当前移除操作收到成功 `participant_removed` 回执（或原操作 GET 恢复确认成功）后关闭。移除现有“无论结果如何 finally 关框”的行为。
6. 已发送的冻结 draft 不再提供普通确认重复 POST。确定拒绝/版本冲突要求关闭、刷新、重新选择再创建新请求；未知结果只查询原请求，沿用已有恢复策略，不能偷偷生成第二个 requestId。
7. 当前确认打开时，把既有反馈渲染到其内部；确认关闭后恢复入口仍显示在工作流。不要在隐藏区域和模态里重复两个可操作恢复按钮，也不能仅剩 toast。
8. 完整详情的取消、成功、目标行消失都优先回到存活的页头入口；账号/任务切换或失权时不能把焦点拉回旧页面。嵌入式取消回到原外层 Dialog 内存活的名单入口，不清除原表单输入；成功按原行为关闭来源快捷操作。提交中继承 `onBusyChange`，外层不得被关闭。
9. 移除覆盖期间，原 SourceAction 表单保持原 key 与挂载，只暂停交互；同一 feedback 只在移除确认里出现。取消只清除该临时确认；不要重置原表单 selection 或对其执行通用 dismiss。需要用真实 Workflow 组件验证此点，单独扩展 mock 了 Workflow 的 source-bridge tests 不足以证明输入保留。

### 文案范围

- 保持现有 key 优先，修正中英文移除 effect，并保留 handlerEffect 条件追加。
- “当前权限”改为“我的主要权限 / My key permissions”，仅表示已有摘要，避免承诺完整 ACL。
- 读取身份回退不再用“查看者”暗示只读；根据当前真实 read/comment 能力用中性“当前访问”说明或直接省略冗余回退角色。详情面板内已通过本人行和权限说明表达身份。
- 增加/复用人数、刷新中、名单操作、关闭和过期状态的本地化 key，维护 locale parity。

## 6. 焦点、可访问性及 Desktop

- 列表用命名 `ul`，按钮有明确名称，触发器有 `aria-expanded`/`aria-controls`/匹配的 `aria-haspopup`；纯头像装饰隐藏于无障碍树。
- Escape 从行菜单、确认到名单逐层处理；点击外部关闭只读名单。确认/邀请使用既有 modal primitives，不自写 focus trap。
- Popover/Sheet 及更多菜单遵守 `PopupVisibilityProvider`；隐藏的保留页面不可通过 Tab 或 portal 继续交互，也不可在页面恢复时复活已关弹层。
- 控件使用 `WebkitAppRegion: "no-drag"` 的必要边界，尤其接近 Electron 标题拖拽区时。真实 OS pointer 验证与 DOM 测试分开记录。
- 过渡使用现有 primitive 动画，并覆盖 reduced-motion；不加装饰性动画。

## 7. 权衡、兼容和回退

选择 header slot 是为了保留原请求唯一所有者，代价是 Workflow 可承载一个页头插槽；新增字段语义局限，不推广成任意页面框架。未选择新 controller/context，因为本任务只移动一个入口；未选择由 Detail 另起 mutation，因为会分裂锁与恢复；未选择常驻人数接口，因为没有业务必要且名单当前逐人检查资格。

无需数据库或服务端迁移，继续兼容只读旧服务器；原 capability/write_context、v1 写门禁及 retained requests 原样生效。不把这次 UI 改动扩展为 API 兼容层。

回退按子任务提交边界执行：可单独撤回 header slot/展示容器，保留已经正确修复的业务文案。涉及移除确认生命周期的改动连同其测试作为一组回退，不能只撤 UI 留一半状态路径。未提交工作树存在其他任务改动，禁止全仓 reset/clean。
