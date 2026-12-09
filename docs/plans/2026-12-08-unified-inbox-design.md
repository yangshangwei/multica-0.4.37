# 统一收件箱：技术方案

日期：2026-12-08；实施：2026-12-09。状态：用户已确认的技术基线；实现与验证差异、执行证据见[交付验证](2026-12-09-unified-inbox-acceptance.md)，实际接口契约见 `.trellis/spec/server/unified-inbox.md`。

前置：[需求说明](2026-12-08-unified-inbox-requirements.md)。后续：[研发任务](2026-12-08-unified-inbox-implementation.md)、[UI 一致性核对](2026-12-08-unified-inbox-ui-review.md)。

## 1. 架构决策

一个账号级收件箱外壳，两个独立来源面板，一个只在入口执行的定位决策。继续使用 `inbox_item` 和 `collaboration_notification`，不改通知生产、不双写、不迁移历史。

```text
侧栏“收件箱” → 账号页 UnifiedInboxPage
                         │
                         ├─ 入口读取：两来源完整计数 / 最早未读 / 最新活跃项
                         ├─ 工作空间面板 → 显式 wsId、slug → 现有 Inbox 业务
                         └─ 协作面板 → Server + viewer → 现有协作业务
```

选择账号页的原因是协作通知在零工作空间、工作空间列表失败时仍须可达。选择现有 `/account` 的原因是桌面已经为其实现身份隔离的单一账号标签、历史、滚动与窗口准入。新增顶层 `/inbox` 会扩大这些既有契约的改造面。

这次包含普通任务详情的请求范围改造、定位窗口和双端路由，研发规模应按中高复杂度评估，不能按“仅增加两个标签”估算。

## 2. 当前实现证据

| 当前事实 | 代码或契约 |
| --- | --- |
| 普通 Inbox 依赖 workspace 路径和 Provider | `packages/views/inbox/components/inbox-page.tsx:128`、`:148` |
| 普通列表无分页；服务端按空间、收件人读取 | `server/pkg/db/queries/inbox.sql:1`、`server/internal/handler/inbox.go:178` |
| 普通未读按组的最新代表项计算，提醒后使用有效时间排序 | `packages/core/inbox/queries.ts:90`、`:144`；`server/pkg/db/queries/inbox.sql` 中 `CountUnreadInbox` |
| 普通打开即已读；已选择项目的再次提醒有防误读保护 | `packages/views/inbox/components/inbox-page.tsx:399`、`:414` |
| 部分普通 mutation 虽然缓存含 wsId，请求却仍依赖环境 header | `packages/core/inbox/mutations.ts:8`、`:63`、`:94` |
| 普通 IssueDetail 的任务与时间线读取也要审计空间范围 | `packages/views/issues/components/issue-detail.tsx`；`packages/core/issues/queries.ts:445`、`:594` |
| 协作按 DESC 游标，每页 50 条 | `packages/core/collaboration/content-queries.ts:50`；`packages/core/api/client.ts:1784` |
| 协作账号读取、过滤、权限脱敏、回执和精确定位已有完整契约 | `.trellis/spec/core/frontend/collaboration-notifications.md`；`server/internal/service/collaboration_notifications.go:148` |
| 账号路由目前只识别工作台与 notifications 两类 | `packages/core/paths/account.ts:18`、`:38` |
| 账号导航清空全局 workspace mirror；账号页不能重新写回空间 | `.trellis/spec/desktop/frontend/account-navigation.md`；`apps/web/platform/account-route.tsx`；`apps/desktop/src/renderer/src/platform/navigation.tsx` |

行号记录本次检查基线 `eafa1405b`；执行前需按符号重定位。

## 3. 路由与入口契约

### 3.1 使用现有账号 scope

保持 `AccountView = current | participating` 仅用于工作台查询。新增独立的 `AccountInboxDestination` 判别分支，避免把通知来源误传给工作台 API。

拟议地址：

```text
/account?view=inbox
/account?view=inbox&workspace=<uuid>
/account?view=inbox&source=workspace&workspace=<uuid>&filter=all&item=<notification-uuid>&issue=<issue-uuid>
/account?view=inbox&source=collaboration&filter=unread&notification=<uuid>&issue=<uuid>#information-<uuid>
/account?view=inbox&source=collaboration&filter=unread&window=<opaque-position>&notification=<uuid>&issue=<uuid>#information-<uuid>
```

`source` 缺省表示自动进入；有 `source`、filter 或 selection 的显式目的地不再跨来源自动决策。普通 `item` 是通知锚点，`issue` 是任务身份；无关联任务时仅有 `item`。协作继续区分通知 UUID、任务 UUID和内容锚点。

纯 builder/parser 统一校验：

- 只接受已知且不重复的参数、合法 UUID、有效 source/filter 组合。
- 工作空间来源必须有可验证 workspace；协作来源不得用 workspace 当权限。
- 评论、资料交接、交付、run、正文等精确锚点互斥；不把出站旧 hash 拼给新选择。
- 非法目标进入可恢复错误态，不猜测消息或解析为另一个来源。

新 `accountRouteKey` 包括 source、workspace、filter、通知/任务选择和协作窗口 position，去掉纯内容 hash。`window` 只接受版本可识别且长度受限的位置 token；它不构成权限，非法值不可静默猜成另一窗口。账号 Server/viewer 身份继续归平台状态所有。

### 3.2 旧入口归一

在 Web 和 Desktop 平台边界保留对旧 URL 的识别，使用一次 `replace` 转换：

| 旧入口 | 转换 |
| --- | --- |
| `/:slug/inbox` 无选择 | 解析真实空间后进入账号收件箱自动模式，绑定原空间 |
| `/:slug/inbox?view=archived|snoozed&issue=...` | 明确工作空间标签和原视图/选择，不执行跨来源定位 |
| `/account?view=notifications&filter=...&notification=...` | 明确协作标签，完整保留选择和 fragment |
| 协作工作台通知链接 | 明确协作标签；保留入口原本的未读视图 |
| OS / 浏览器通知 | 保留原消息、源空间、评论等目标；转换路由，不另选最早未读 |

这是已存在 URL 和已安装客户端的边界兼容，不保留两套新业务页面。旧 parser 可用于边界解析；内部新链接只由新 builder 生成。

实现补充：系统通知点击同步读取 Query 中的空间目录。有缓存时立即进入明确账号目的地；目录尚未加载时立即进入携带 `issue` 和 `item` 的原空间兼容地址，由旧路由解析器完成查找。桥接回调不等待异步查询，避免覆盖后续手动操作。旧路由提交前检查 API 实例、session scope、viewer 和导航尝试；Web 桥接只在公共认证 provider 挂载一次，因此账号页也能接收通知点击。

桌面归入现有账号标签，不新建第三种 scope 或第二套 store。通知详情不得误入普通任务 popout 协议。修改后的共享纯路径校验器须重新打包到 Main/preload，验证旧持久标签恢复后不会额外复制标签。

### 3.3 工作空间选择

明确带入的有效空间优先；否则使用已有导航记忆中的可访问空间，再选择成员列表中的有效首项。空间切换由用户明确操作，并绑定其 id/slug。

本期不扫描所有普通空间寻找最早消息。其他空间未读由现有 `unread-summary` 提示，并在空间切换器中显示。一级入口提示点按“所选空间 + 协作”口径；其他空间的提示留在空间切换器，避免进入后看不到触发提示的来源。

零工作空间时普通面板为不适用；列表失败时为未知，不能伪装成不适用。协作仍独立工作。

## 4. 入口 API 与准确时间

### 4.1 拟议读取

```text
GET /api/me/inbox-entry?workspace_id=<uuid>
```

账号验证后，在一个只读 repeatable-read 事务中读取两类候选和计数；一并固定数据库时钟供 snooze 判定。显式验证空间成员资格，客户端传入 workspace_id 不构成授权。无 workspace_id 时普通来源标记 `not_applicable`，协作正常读取。

拟议响应形状：

```ts
type InboxEntry = {
  entry_version: 1;
  evaluated_at: string; // RFC3339 with preserved database precision
  workspace: {
    status: "ready" | "not_applicable";
    workspace_id: string | null;
    unread_count: number;
    active_count: number;
    oldest_unread: WorkspaceCandidate | null;
    newest_active: WorkspaceCandidate | null;
  };
  collaboration: {
    status: "ready";
    unread_count: number;
    active_count: number;
    oldest_unread: CollaborationCandidate | null;
    newest_active: CollaborationCandidate | null;
  };
};
```

两个 Candidate 都包含 `id`、`attention_at`、`attention_order`；后者是 UTC epoch microseconds 的十进制字符串，用 BigInt 比较，避免 JS Date 的毫秒精度把实际先后误判为平局。普通候选另含 workspace_id、group_kind、group_id 和完整的规范列表代表行；协作候选采用现有经过权限投影的通知 DTO。

`oldest_unread=null` 表示服务端成功读取且无有效未读；不是错误默认值。`status=ready` 时 count 与候选一致；数量必须是非负安全整数，版本和请求空间必须匹配。新 Core schema 对这些关键字段使用 fail-closed 解析，通过项目统一 API 边界设施报告 unavailable，不使用伪造空对象 fallback。

不通过返回任意 href 驱动导航，Core 从验证后的候选构造路由。

### 4.2 服务端候选算法

普通来源：

1. 过滤授权空间、个人收件人、未归档且任务仍有效的记录。
2. 连接 `inbox_snooze`；排除未来提醒，按照现有规则计算到期 `effective_read`。
3. 按 `(workspace_id, group_kind, group_id)` 分组，使用 `(created_at DESC, id DESC)` 取最新原始代表行。
4. 仅保留代表行有效未读；比较时间 `GREATEST(created_at, effective_reminded_at)`，按照 `(attention_at ASC, id ASC)` 取最早。
5. count 与 candidate 必须使用同一份组投影；普通详情引用代表通知 id，不能误用 group_id 调用通知写接口。

协作来源：

1. 按当前 recipient 过滤 `read_at IS NULL AND archived_at IS NULL`。
2. 使用 `(created_at ASC, id ASC)` 查最早，不受 DESC 首页 50 条限制。
3. 复用现有权限投影；removed/denied 通知可成为无私有内容的待处理记录，返回不可打开状态，不泄漏标题、任务/来源标识和 fragment。

复用必须涵盖现有 `informationReadFence` 等读后权限检查，不仅是事务内 DTO 映射；若最终 fence 发现权限变化，执行原有安全降级/拒绝语义，不能发送已缓存的私有内容。

跨来源比较：优先 attention_order；完全相同则工作空间先于协作，然后通知 UUID 字典序。候选计算只读，不生成 read/archive 回执。

无未读时使用 active_count/newest_active 和现有身份范围的导航记忆落实 PRD 默认规则，普通 archived/snoozed 不算 active。

### 4.3 错误与版本

- 非法 UUID、重复或未知参数：400，无查询。
- 显式空间已撤销/不存在：不退回其他空间冒充完整比较。展示空间恢复入口，可由用户继续进入协作。
- 整体读取错误：呈现定位失败，保留独立面板手动读取，不选已成功来源并声称它是全局最早。
- 旧服务端 404/版本缺失：能力缺失提示，两个现有来源仍可手动进入；不扫描所有协作页伪装支持。
- 兼容先发布只读接口和协作窗口扩展，再发布客户端。现有接口默认行为不变，旧客户端继续正常使用。

## 5. 最早协作消息的列表定位

仅返回目标不够：目标可能在 1,000 条通知之后，不能让客户端连续拉 20 页再定位。

扩展现有协作列表为可定位窗口，保留默认列表的行为：

```text
GET /api/me/collaboration-notifications?view=unread&anchor=<notification-uuid>&limit=50
GET /api/me/collaboration-notifications?view=unread&position=<opaque-position>&limit=50
GET /api/me/collaboration-notifications?view=unread&newer_cursor=<opaque>&limit=50
GET /api/me/collaboration-notifications?view=unread&cursor=<opaque>&limit=50
```

初始 anchor、恢复 position、newer_cursor、cursor 互斥；新增模式必须响应 `window_version:1` 和匹配的 view。anchor 回包包括 `anchor_id`、稳定的 `position_cursor`、DESC 排序的 items、`newer_cursor` 与 `next_cursor`。位置 token 保存原中心的 `(created_at,id)` 和 view，并有版本及完整性校验；它不要求该记录永久留在当前筛选中。

- 先按 recipient、当前 view 验证 anchor 所有权及资格，再查其两侧的有界窗口；目标为最老未读时，回包包含目标和它附近的较新消息。
- 初次 anchor 验证成功后以返回的 position 建立窗口并将其写入明确目的地。之后 mutation 失效、定时/聚焦/重连刷新、切回标签及历史恢复都通过 position 读取当前位置的最新有效行，不再重复要求原 anchor 未读。原 anchor 已读或归档时可从 items 省略；它的授权详情独立保留，失权则清除。位置附近无记录时可显示真实空窗口，并提供“返回最新消息”，不自动选择别项。
- 较新方向以 tuple `>`、ASC LIMIT+1 查询，反转后 prepend；较早方向以 tuple `<`、DESC 查询并 append。
- 每次读取重新做当前收件人/内容权限检查；游标只定位，不能赋予权限。opaque cursor 绑定 view、边界及方向并校验。
- 初次 anchor 为短生命周期定位读取；正式窗口缓存按 `Server/viewer/view/position` 与普通头页分开，页链按方向、边界验证和 UUID 去重。窗口状态不是完整头页，任一方向仍有游标就不能声称“全部加载完毕”。刷新从稳定 position 重建页链，不继续使用已失效的页边界；恢复滚动等待对应行就绪。
- UI 仅增加列表顶部“加载更新消息”、底部“加载更早消息”。选择锚点的行真正存在于列表后再滚动/聚焦，使用已有虚拟列表定位机制，不伪造一个脱离页链的通知。
- 用户再次点击“全部/未读”筛选可返回普通最新头页；Back/Forward 则恢复原 position 和两个方向的已加载窗口/滚动。
- 已确认 read/archive 导致目标离开筛选时，延用当前授权详情与现有焦点恢复；不重放操作，也不重复自动定位。

如果首次 anchor 读取时已不再符合资格，返回明确的 `anchor_unavailable` 状态；入口仅在提交定位前最多重新计算一次。定位提交后不再重算或换消息。被撤销的内容只展示安全通知，不能因重新定位又挂载私有 detail。稳定 position 读取不因原 anchor 已处理返回 409；无效/不兼容 position 提供恢复入口，不冒充有效空窗口。

现有 recipient/time 索引具备逆向扫描基础；执行时用真实迁移数据库检查计划与耗时再决定是否增加索引。若需要新增索引，使用独立单语句 `CREATE INDEX CONCURRENTLY` 迁移，不新增外键。

## 6. 客户端一次性定位

拟议 Core 纯函数 `resolveInboxEntry(snapshot, context)` 只计算目的地与原因，不导航、不写 read、不修改 Query。

状态流程：

```text
显式入口 → resolving → 候选已验证 → 定位数据就绪 → committed
                     ↘ 用户手动操作 → cancelled
                     ↘ 失败/能力缺失 → recoverable error
                     ↘ 目标已变化 → 最多一次重新读取 → committed 或列表提示
```

每次显式入口持有一个本地 intent token，绑定 Server、viewer、workspace 和平台 navigationKey。提交前再次比较当前 token；来源更换、手动点击、登出或导航离开立即取消旧 intent。

实际实现还通过现有 `NavigationProvider` 的 `getNavigationAttemptKey()` 同步观察尚未提交的导航。Next.js 加载新页面期间，旧组件和 `navigationKey` 可能暂时不变；push/replace/back/forward、scope resume、原生历史和 Desktop 标签切换开始时，就必须让旧异步定位失效。`navigationKey` 继续表示已提交视图，服务焦点和历史恢复；`preserveView` 别名归一不取消当前视图。没有增加 store 或 scope。

先锁定进入候选，再导航和允许相应已读行为：

1. 入口 API 成功，纯函数计算 source/target/filter。
2. 普通列表或协作 anchor 窗口读取成功，目标身份和当前权限仍有效。
3. 用 `replace` 一次提交明确目的地，消费 intent；中间自动入口不额外污染历史。
4. 列表可见后滚动到目标，详情定位正确锚点。普通自动打开沿用原已读，协作无隐式写。
5. 同一轮 count、selection、WS、refetch 的变化均不能重启入口决策。

存在有效未读候选的 fresh entry 进入普通 `all` 或协作 `unread`；无未读按 PRD §4.3 恢复有效位置或使用 `all`。历史恢复、显式目的地、手动标签切换不进入此状态机。

手动切换标签恢复本次会话该标签的有效 filter/selection/滚动；首次进入标签时显示该来源默认列表，不重新跨来源计算。查询、草稿和列表保持按来源隔离，隐藏面板不得写 read 或抢焦点。

高级筛选使用本次入口的临时旁路，不能修改 `useInboxFilterStore` 的保存值。明确提示并提供恢复筛选；用户一旦恢复或修改筛选，自动定位已消费。

## 7. 组件与请求边界

### 7.1 共享层

- `packages/views/inbox/`：`UnifiedInboxPage` 负责标题、顶部标签、范围、计数和入口状态。
- 从现有 `InboxPage` 提取普通面板，保留列表、菜单、批量处理、稍后提醒和详情业务；用明确的 destination 和 navigation callback 驱动，移除对当前 pathname 必然为 workspace 的假设。
- 从协作通知页面提取可嵌入面板；复用 `CollaborationDetail` 和保护查询，替换硬编码 account notifications 链接。
- `packages/core/inbox/`：新入口 schema/query/纯决策函数；导航 union 与 builder 放在 `core/paths/`。
- Web 与 Desktop 的 route、header/mirror、历史与滚动适配留在各自 platform。

### 7.2 普通详情不能依赖环境空间

账号页始终保持全局 `setCurrentWorkspace(null, null)`。普通面板用局部 `WorkspaceIdProvider` 提供确定的 wsId，但 Provider 本身不足以保证请求正确。

执行前必须完成从普通 Inbox 详情可达的请求清单：任务详情、时间线、评论、附件、状态/优先级、成员、项目、反应、关注、执行与失败诊断、快捷操作、批量处理、稍后提醒。其 Query、mutation 和下载/操作入口都绑定捕获的来源 workspace，调用 `workspaceRequestInit` 或现有等价显式请求参数。共享 hook 可接收明确 wsId；不能新增隐藏全局 workspace 单例或把账号页伪装成 workspace 路由。

页面中的任务原页链接、修改键/中键打开、返回路径由明确 slug 构建并经过 NavigationAdapter。账号下的普通消息详情和协作详情必须使用不同身份与草稿 key。

这一改造需要回归普通工作空间页面消费者，并在实现任务中先完成。只有清单逐项验证后，账号壳才可挂载普通面板。

### 7.3 Query、实时与隐私

- 入口 Query key：`["inbox-entry", apiScope, viewerId, workspaceId|null]`，带 intent 时刻的强制新读取；不要直接信任过期候选。
- 普通现有 list key 保留 workspace；新增账号入口缓存必须包含服务器/用户。
- 协作继续使用受保护 `CollaborationScope`、访问撤销和读取取消边界。
- 普通读写及 `inbox:new/updated/unread`、协作相关事件均失效入口摘要与所属来源缓存；后台只更新计数，不执行自动导航。
- 查询失败时 unknown 与 zero 分离；一级点可因任一已知正数点亮，零个已知正数但有未知时不宣称“全部已读”。
- 不在 Zustand 存服务端候选、未读数或通知 payload；沿用现有 platform memento 保存身份范围内的路由/滚动。

## 8. 其他功能的衔接

近期导航修复已将搜索在协作通知页保持可达。新壳必须保留有效空间下搜索入口和快捷键；零空间时不伪造工作空间搜索权限。

更新帮助页上下文、标题、快捷导航、通知跳转与中英文文案；发布说明只描述真实已完成行为。

本轮开始检查时，已有 `.trellis/tasks/12-08-inbox-pinning/` 处于 planning；结束检查时，共享工作副本已出现该能力的未提交实现，涉及 Inbox Query、菜单、列表及服务端等重叠文件。这些变更不属于本轮规划，也未经本轮审查，不能继续假设置顶只存在于草案。执行前重新检查其最终契约与文件所有权。置顶只改变显示位置，不改变本次最早未读选取；若原位置在折叠置顶区，自动定位必须展开对应区域并定位一次。不得在本任务顺带实现或覆盖置顶。

## 9. 方案取舍与回退

| 未采用方案 | 原因 |
| --- | --- |
| 两接口首页数据拼接求最早 | 协作首页不完整，会漏最早通知；异步返回顺序会造成跳动 |
| 连续读取所有协作页 | 请求数量随历史增长，冷启动无法有界 |
| 两类通知直接合表 | 扩大权限、历史状态、归档与生成逻辑风险，入口合并不需要它 |
| 普通面板挂一个 Provider 就结束 | 无法修复依赖全局 header 的 API，可能串空间 |
| 新建全局 `/inbox` 和新的桌面 scope/store | 重复现有账号标签、身份隔离和历史能力 |
| 任意刷新后重新选最早 | 普通自动已读会引发连跳并消耗用户未读，打断阅读 |

采用服务端向后兼容的先行发布。客户端回退到上一版本时已有表、回执及旧接口仍有效；不得通过删除新通知或重置已读状态回退。

上线门槛：准确定位跨页最老项、普通请求闭包不串空间、双端历史和原菜单能力回归全部通过。详细证据由研发任务逐项记录，本设计文档不是运行通过证明。
