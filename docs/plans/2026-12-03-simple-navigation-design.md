# 精简导航与常用入口：技术方案

编写日期：2026-12-03。原始依据：当时的工作树与 HEAD `315ac130d`；当时工作树还有其他会话修改。

范围见[需求说明](2026-12-03-simple-navigation-requirements.md)，实施顺序见[研发步骤](2026-12-03-simple-navigation.md)。本文保留研发前的设计依据。

> 2026-12-05 归档核对：本方案的主体已在 `132f09e636` 实现，后续 `6a7841c00f` 和 `6a17d7dca1` 分别调整了账号菜单中的模式入口和更多面板内的固定操作。下文的拟新增文件、原始接口和实施步骤是历史设计，不应当作当前待办；当前契约见[导航规范](../../.trellis/spec/core/frontend/global-scope-navigation.md)。本次未重新执行功能验收。

## 1. 现有实现与复用点

| 现有落点 | 已核实行为 | 本次处理 |
| --- | --- | --- |
| `packages/views/layout/app-sidebar.tsx` | 共享目录；实际工作空间与账号预览分支；协作；图标栏更多菜单；通知观察者 | 在既有作用域下增加精简呈现，保留数据及创建流程 |
| `packages/core/navigation/sidebar-preferences.ts` | `multica_sidebar_preferences` 保存四组展开偏好，`skipHydration: true` | 在同一 store 中附加个人导航偏好映射 |
| `packages/views/layout/sidebar-navigation-group.tsx` | 手动折叠及活动路由自动揭示 | 保持完整模式契约，不拿分组开合模拟精简模式 |
| `packages/views/settings/components/preferences-tab.tsx` | 现有个人偏好表单 | 加入模式和编辑入口，无新设置路由 |
| `packages/ui/components/ui/sidebar.tsx` | 展开、64px inset 图标栏、响应式抽屉、宽度和焦点 | 不添加业务模式状态，不持久化 open/collapsed |
| `packages/core/paths/account.ts` | 解析 `/account` 的 view、issue、通知与 fragment | 活动项与协作目的地继续用现有解析器 |
| `packages/views/layout/route-icon-components.tsx` | 从目标路径推导图标 | 继续复用，避免侧栏图标与桌面标签图标不一致 |
| `packages/views/layout/sidebar-pins.tsx` | 服务端任务/项目/视图固定项及交互 | 与新“常用入口”完全独立，无 API 或数据迁移 |

Web 工作空间 layout、Web `platform/account-shell.tsx` / `scope-shell.tsx`、桌面 `components/desktop-layout.tsx` 均已接入共享侧栏。本次没有新增路由、后端接口或数据库迁移的需求，也不新增依赖。

## 2. 状态与模块边界

```mermaid
flowchart TD
    A[服务器与已登录用户] --> B[共享偏好 Hook]
    C[StorageAdapter] --> D[Core sidebar-preferences]
    B --> D
    E[现有目录与路由] --> F[导航呈现计算]
    G[现有能力与通知 Query] --> F
    D --> F
    F --> H[共享 AppSidebar]
    H --> I[精简常用入口与更多面板]
    H --> J[现有完整目录]
    K[侧栏模式控件与偏好设置] --> D
    L[编辑导航面板] --> D
    H --> M[NavigationAdapter 原有跳转]
```

- Core 负责模式、稳定入口 ID、数据归一化、持久化与明确 owner 的更新。
- Views 负责文案、图标、目录分组、能力呈现、路由活动状态和面板交互。
- React Query 继续拥有通知、功能能力和实体固定项。新 store 不保存任何服务端数据。
- 通用 UI 负责 Popover / Sheet / Checkbox / Input 等原语，不依赖 `@multica/core`。
- Web 和 Desktop 的平台适配器继续拥有路由、工作空间切换、账号恢复及窗口约束。

## 3. 持久化模型

在现有 `sidebar-preferences.ts` 中扩展，保留 `groups` 的当前全局语义：

```ts
type SidebarNavigationMode = "simple" | "full";

type SidebarEntryId =
  | "chat" | "myIssues" | "issues" | "projects"
  | "agents" | "collaboration" | "iterations" | "triage"
  | "squads" | "autopilots" | "skills" | "mcp"
  | "runtimes" | "marketplace" | "usage";

interface SidebarNavigationPreferences {
  mode: SidebarNavigationMode;
  pinnedEntryIds: readonly SidebarEntryId[];
}

interface SidebarPreferences {
  groups: Record<SidebarGroup, boolean>;
  navigationByOwner: Record<string, SidebarNavigationPreferences>;
  setGroupOpen(group: SidebarGroup, open: boolean): void;
  setNavigationMode(owner: string, mode: SidebarNavigationMode): void;
  setPinnedNavigation(owner: string, ids: readonly SidebarEntryId[]): void;
  resetPinnedNavigation(owner: string): void;
}
```

以上为设计接口，实施时沿用仓库实际导出风格。建议新增 `packages/core/navigation/sidebar-navigation.ts`，容纳 ID 集合、默认值、归一化及 owner key 纯函数，避免 store 和 Views 各自维护默认数组。

默认值使用稳定常量：`mode: "full"`，`pinnedEntryIds: ["chat", "myIssues", "projects", "agents", "collaboration"]`。没有 owner 或对应记录时返回同一默认引用，不能在 Zustand selector 中新建对象/数组。

### 3.1 owner 与生命周期

owner 为 `JSON.stringify([getApi().getBaseUrl(), user.id])`。Web 的空 base URL 是合法同源服务器表示；浏览器存储由 origin 自然隔离。不要把空字符串认作未初始化。

只在已认证且具有有效 user ID 时生成 owner。统一的共享 Hook 放在 `packages/views/layout/use-sidebar-navigation-preferences.ts`，同时供侧栏与偏好设置使用。订阅 auth 状态与现有服务切换生命周期，在渲染时为当前 API/用户计算 owner；不建立可变的“当前 owner”单例。

- 不包含 workspace ID/slug：同账号在各工作空间使用同一菜单选择。
- 不包含 session epoch：重新登录不会丢失持久偏好。
- 不复用 Web `navigation-owner.ts` 的会话级 key；它用于浏览恢复，生命周期不同。
- 不使用 `createWorkspaceAwareStorage`：账号页和零工作空间也需要读写偏好。
- owner 为空时只展示默认状态，不写记录。换账号直接选取新 owner，不经过上一个账号的配置。
- 退出登录保留非敏感的菜单偏好记录；既有业务草稿/Query/session 清理照常执行。静态菜单 ID 不包含名称、权限、通知或实体数据。

### 3.2 hydration、兼容与异常

继续使用同一存储键和现有 version 0，采用附加字段读取；旧记录只有 `groups` 时，映射为空并回退默认值。无需双写旧新 key，也不需要修改现有分组记录。

现有 AppSidebar 的客户端 rehydrate 保留；共享 Hook 应保证偏好设置独立挂载时也完成 hydration。所有编辑在确认已有同步存储读取完成后再写入，避免旧记录覆盖本次明确选择。可参考 `workspace-name-preferences.ts` 的“先 hydration，再修改”做法，但隔离键必须包含服务器。

归一化规则由 Core 单元测试覆盖：

1. 非法 mode 回退 `full`。
2. 缺失/非数组 pinnedEntryIds 回退推荐五项。
3. 数组去未知 ID、去重，保留有效项的原顺序；补回一次 `myIssues`。合法空数组等价于最小菜单 `myIssues`，不擅自恢复全部推荐项。
4. 能力暂不可用只影响渲染，不从持久化记录删除 ID。
5. 映射中的损坏记录独立处理，不使其他 owner 的偏好或 groups 失效。
6. JSON 损坏或 StorageAdapter 读写异常不阻塞导航；保持内存操作，不使用“已永久保存”的错误提示。
7. 重置入口只操作当前 owner 的 pinnedEntryIds；不重置模式、groups、实体 pins 或其他 owner。

首屏 SSR/客户端保持相同的完整模式；客户端 effect 后恢复已存偏好。不增加阻塞主内容的 skeleton，不在 render 阶段直接访问浏览器存储。

本期仅保证当前应用实例同步和后续读取恢复。独立窗口写同一 key 的竞态与实时同步没有既有保证；需要该能力时应另行采用按 owner 存储或冲突合并，不宣称已支持。

## 4. 目录与可见性计算

建议将 `app-sidebar.tsx` 中的静态 nav 数组迁至 `packages/views/layout/sidebar-navigation-model.ts`。它是小型静态目录和纯计算模块，不做插件注册系统。完整模式和精简模式共用现有目的地键，Core ID 集合与 Views 目录通过穷尽类型检查约束。

输入：当前模式、已固定 ID、真实/预览工作空间、现有能力快照、当前完整路径、是否为图标呈现。输出：常用入口、全部可用目录、当前入口、是否由“更多”承载当前位置。文案在 render 中从现有 i18n key 解析；不持久化中文名称、图标或 URL。

| 入口 | 可见/可用规则 |
| --- | --- |
| 普通工作空间模块 | 需要已显示的有效工作空间；实际跳转仍由服务器和已有页面权限校验 |
| 迭代 | `supported === true && manual === true && enabled === true` |
| 分拣台 | `enabled === true` |
| 协作及协作通知 | 登录账号作用域，不依赖工作空间存在 |
| 搜索 | 保留真实工作空间内的搜索 slot；账号预览不挂载搜索 |
| 新建任务 | 保留已有禁用说明及跨作用域 intent 流程 |

使用现有路径函数；工作空间子页面保留父入口选中；账号路径由 `parseAccountPath(currentPath(navigation))` 解析，不能只看 pathname，因为列表/通知共用 `/account`。

常用入口中没有当前目的地时，更多按钮标明当前位置，面板内高亮对应具体项；不自动修改固定列表。协作通知走独立提醒选中态；账号管理目的地不误判为普通协作。

“更多”展示全部可用业务目的地，所以已固定入口也可在其中找到；同一面板内每个目的地只出现一次。协作聚合项在面板中展开为明确动作，不嵌套第二层。

## 5. 界面组件与数据所有权

拟新增共享组件：

| 文件 | 责任 |
| --- | --- |
| `sidebar-navigation-mode-control.tsx` | 展开状态下的精简/完整切换；图标栏中的可访问模式菜单 |
| `sidebar-navigation-panel.tsx` | 单层可搜索功能目录，也可仅显示协作组；原生链接和明确动作 |
| `sidebar-navigation-editor.tsx` | 复选框编辑常用入口、不可用说明、恢复默认入口 |
| `use-sidebar-navigation-preferences.ts` | auth/server owner、hydration、稳定偏好选择与显式 owner 写入 |
| `sidebar-navigation-model.ts` | 静态目录与模式/能力/路由呈现计算 |

继续使用 `AppSidebar` 的单个 shell。不要分别复制两个完整 AppSidebar，也不要给整个侧栏、内容页或业务创建对话框加上 mode 作为 key。

局部整理限于实现双模式所必需的部分：抽取静态目录，将通知数据读取与具体菜单位置解耦，让同一个数据结果供目录和提醒区域使用。先用现有测试锁住行为，再改这一边界，不顺手重构 pin 排序、路由或搜索。

### 5.1 通知与查询

`WorkspaceNavigation` 继续只在真实工作空间下挂载 inbox、chat、能力、pins 查询。账号预览继续使用 `WorkspacePreview` 的 cache-only 能力读取；不能为了更多或编辑器新增工作空间网络请求。

工作空间数据持有者向共享呈现层传递目录和通知所需的数据/节点；用 props/slots 组合到目录与底部提醒区。协作通知 observer 可在共享侧栏的账号数据层持有一次，向完整协作组和精简提醒区传值，保留现有 scope 校验、WS invalidation 和 enabled 条件。不要用新的 Context 或第二份 Zustand store 搬运这些服务器数据。

完整与精简分支不能各挂载一份观察者再用 CSS 隐藏；切换模式不取消必要的通知观察。AI 对话取消固定时仍通过真实工作空间的数据持有者计算未读；更多入口的提示只反映 chat 的已知消息数，不求和两套通知。

### 5.2 面板交互

- 桌面更多面板使用现有 Popover 原语和 Input；内部普通分组列表使用 AppLink。混合搜索框、链接、操作按钮时不伪装成多层 ARIA menu。
- 编辑导航用既有 Sheet；当前“自由固定”预览里的右侧面板转成真实可关闭的编辑 Sheet，关闭后释放空间，不永久挤压内容。
- 窄屏导航抽屉打开编辑/更多前，交接给一个面板，避免两个 focus trap 并存。模式切换本身不导航、不关闭业务编辑器。
- 关闭/取消返回实际可见的 opener；若 opener 因切换/取消固定被卸载，返回更多或平台侧栏按钮。不能将焦点交还隐藏 DOM。
- 从目录选中链接后按原有路由规则关闭临时面板；仅切换搜索或勾选不会改变路径。
- 使用现有字级语义 token、颜色 token、Lucide 图标和 Base UI 原语；不复制预览的硬编码 CSS。

### 5.3 协作创建与恢复

保留 `CollaborationCreationEntry` 在 Sidebar 之外的位置和现有 `creationKey`（apiScope/user/workspace）；mode、固定列表及响应式形态不能进入这个 key。

扩展当前只区分 iconCollapsed 的 focus-return 逻辑，记录本次真实创建入口并提供可见 fallback。已有 `compactInitialFocus`、取消重开抽屉、成功导航不重开抽屉的语义保持。

调用现有 `onStartCollaboration`，源工作空间仍是 sidebar 显示的工作空间。普通新建任务继续经过 intent → 真实 workspace provider → registry 的一次性消费过程。编辑菜单与切换模式都不清空该 intent，也不把预览工作空间安装到 API header。

## 6. 侧栏模式矩阵

| 内容模式 | 大屏展开 | 大屏图标栏 | 窄屏 Sheet |
| --- | --- | --- | --- |
| 完整 | 原分组和通知位置 | 原 common rail / SidebarMore 行为 | 原完整文字目录 |
| 精简 | 用户常用入口＋更多＋独立提醒 | 同一组常用入口的图标及提示＋更多；模式菜单始终可达 | 同一组精简入口，保留文字；更多、编辑与模式可操作 |

不更改当前 1024–1279px 自动折叠、1024px 以下 Sheet、256px 默认展开宽度、200–360px 可调范围及 64px inset rail。sidebar open/collapsed 仍不持久化；`sidebar_width` 与导航偏好互不覆盖。

如果用户主动固定很多模块，按原侧栏滚动处理，不静默截断菜单。固定的提醒/底部工具占用过多空间时沿用短窗口滚动策略，必须验证真实几何，避免只通过 CSS class 测试。

## 7. 文案与设置

复用现有 preferences tab：新增“导航模式”和“编辑导航”。侧栏也提供入口，因为账号页、零工作空间时不能依赖工作空间设置。

新增中英 key 覆盖：精简 / Simple、完整 / Full、常用入口 / Favorites、编辑导航 / Customize navigation、恢复默认入口 / Reset favorites、更多功能 / More、未固定的当前页面、不可用/能力未知说明。现有实体“固定”不改名为菜单收藏。

## 8. 兼容、发布和回退

- 第一版完整模式默认，使现有用户/旧测试入口稳定。精简是显式选择。
- 所有改变是前端视图偏好；隐藏不是授权。原路由仍可深链接，API 权限继续生效。
- 不新增跨端同步承诺；Web 与 Desktop 使用相同规则，但各自本机存储独立。
- 回退到完整模式立即恢复现有目录，用户常用选择仍保留。撤回功能代码时，旧实现忽略附加偏好字段即可；不需要数据库回滚。旧客户端后续写偏好可能丢弃新字段，这在撤回期间可接受。
- 研发完成后更新 `.trellis/spec/core/frontend/global-scope-navigation.md` 的“仅 groups”“compact 总是完整目录”“图标栏固定常用项”条款，明确它们只适用于完整模式或已扩展。只在实现验证后更新已实现契约，本轮不提前改规范事实。

## 9. 不采用的方案

| 方案 | 不采用原因 |
| --- | --- |
| 用现有 open/collapsed 当精简开关 | 把内容和尺寸混在一起，响应式变化会改变用户选择 |
| 单独做第二套路由或应用 shell | 导航、通知、创建草稿与权限容易分叉 |
| 新建后端个人配置接口 | 首期本机偏好已经满足目标，会扩大跨版本兼容与同步范围 |
| 使用实体 pins API 保存菜单 | 菜单 ID 与任务/项目/视图实体不是同类数据 |
| 以存储缺失或 onboarded_at 识别新用户 | 清缓存和旧服务字段回退都会误判 |
| 靠 CSS 隐藏完整目录作为精简 | 无效入口仍可能可聚焦，Query/订阅会重复，活动态和焦点无法保证 |
| 首期加入拖拽、使用频率学习或主页改版 | 增加不必要的状态、测试与解释成本，偏离导航精简目标 |
