# 协作任务创建开发任务：方案 A 交互与技术设计

日期：2026-12-06。状态：方案 A 已按此设计实施并完成验收，尚未发布到远端。

关联：[需求说明](2026-12-06-personal-work-creation-a-prd.md) · [研发任务分解](2026-12-06-personal-work-creation-a-implementation.md)

## 1. 设计决策

采用单页表单：工作空间搜索选择 → 智能体与初始状态 → 任务内容 → 创建预览 → 提交。扩大关键字段的可识别范围，复用项目现有选择、焦点、头像及状态机制。

本会话中已完成的 `QuickCreateActorPicker` 集成属于实施基线，不能回退。原型中的模拟 API、固定状态数组、示例文案和独立样式不能直接复制成生产逻辑。

## 2. 布局与组件行为

```text
创建我的开发任务                                      放大 / 关闭

目标工作空间
[ 头像  名称                                             v ]
[       工作空间标识                                      ]
任务将在此创建，智能体也从这个工作空间中选择。

智能体                              初始状态
[ 头像  名称                 v ]    [ 状态图标 名称    v ]
初始状态会影响任务创建后是否触发智能体，请查看下方的创建预览。

任务标题
[                                                       ]
带入的需求与验收条件
[                                                       ]

创建预览
当前选择的服务端预览结果及必要说明 / 加载 / 失败与重试

内容可见范围说明                              取消  创建并打开
```

- 桌面弹窗优先使用项目现有宽度档位 `sm:max-w-3xl`，与约 760px 的设计参考相近；沿用最大高度 85dvh、最大化和拖拽区域约束。
- 智能体与状态在可用宽度足够时按约 2:1 两列排列；窄屏单列，智能体在前。两列均 `min-w-0`，防止长名称撑开。
- 关键入口使用语义字号和颜色；主字段高度至少 44px，工作空间容纳两行身份信息。不得修改全局 Select/Button 默认尺寸来满足此弹窗。
- 保留固定标题和底部操作。中间区域负责滚动；空间选择、提示、恢复条目增加后，重新实测 375×667、390×844、1280×900 及最大化场景。
- 创建预览放在需求之后、操作区之前，与状态说明形成明确关联。可见范围说明放在底部操作附近，文字允许换行。

### 2.1 工作空间选择面板

复用 `PropertyPicker`、`PickerItem` 和 `WorkspaceAvatar`，在 `packages/views/collaboration/` 内组合 `PersonalWorkWorkspacePicker`。本次只服务当前建单场景；不顺手替换全局空间切换器。

面板规则：

1. 全宽触发器。未选中显示占位文字；选中显示头像、名称、slug 及箭头。值按 workspace ID 绑定。
2. 面板与触发器对齐，宽度优先跟随触发器，同时限制在视口边距内；弹层通过共享 Portal 呈现。
3. 使用完整已加载目录进行本地搜索，不对每个按键请求服务器。匹配 name/slug，trim 后忽略大小写；名称可复用已有 `matchesPinyin` 保持中文搜索习惯。
4. 保持服务器目录的现有顺序，不引入收藏、最近使用或新的持久化排序。
5. 行展示头像、名称、slug、选中勾选。搜索和选择均不得启动任务或跳转工作空间路由。
6. 目录初次加载与失败独立展示；有缓存的刷新失败保留列表并显示重试提示，不谎称无空间。权限拒绝沿用现有查询访问处理，不能将无效缓存当成可访问证明。
7. 无匹配展示搜索空态，不清除已选工作空间。关闭面板清空搜索，重开显示全部。
8. 采用命名 listbox、带 `optionId` 的行和 `navigationResetKey`，复用已有方向键与 Enter 行为。按钮保留稳定字段名，通过描述关联完整选中值。

推荐输入边界（类型示意，实施时复用现成类型）：

```ts
type PersonalWorkWorkspacePickerProps = {
  workspaces: Workspace[];
  selectedId: string;
  onSelect: (workspaceId: string) => void;
  disabled: boolean;
  pending: boolean;
  error: boolean;
  hasData: boolean;
  onRetry: () => void;
};
```

组件只拥有 `open`、`query` 等临时 UI 状态；父级继续拥有 workspace ID、Query 及恢复逻辑。

### 2.2 初始状态

继续复用 `StatusPicker`、`useStatusOptions(wsId)`、`useStatusLabel(wsId)`、`StatusIcon`；不新建独立状态枚举。

- 调用方通过 `triggerRender` 和 `trigger` 定义表单按钮：图标、当前状态名、箭头。状态颜色继续通过现有目录解析，内置状态使用主题 token。
- 可给 `StatusPicker` 增加可选 `getOptionDescription(option)` 渲染接口，默认不显示描述；只由本表单提供类别解释，其他调用方保持原样。
- 待规划类别说明“只创建任务，暂不触发智能体”；待办说明“创建后按规则交给智能体处理”。其他类别描述工作流含义，不对执行作保证。未知类别只显示通用说明。
- 自定义状态始终使用空间保存的名称。不得用 `categoryOf` 对未知 key 的默认 todo 回退作为执行判断或有效性证明。
- 状态目录初次加载/读取失败时，显示反馈并阻止未确认的创建。可用缓存可继续展示；有明确访问拒绝时按现有访问边界处理。
- 已保存的状态若在可信的非空目录中已归档，显示原值和失效说明，要求重选；目录中未找到时提示刷新或重新选择，不断言已经删除，不静默覆写草稿。
- `locked`/提交中时按钮原生禁用，`onUpdate` 再守卫；已打开的面板关闭，键盘无法越过锁定。不能只靠 `pointer-events-none`。

**目录回退的确定性规则：** 当前 API 会把空目录或部分异常响应归为 `statuses: []`，`useStatusOptions` 会生成内置选项。本次保留该兼容行为，不把“HTTP 成功且目录为空”当成自定义状态已被删除的证据。

| 目录情况 | 当前值 | 表单决策 |
| --- | --- | --- |
| 初次加载中，或无可用缓存的请求错误 | 任意状态 | 显示加载/重试；暂不创建 |
| 已返回空目录/兼容回退 | 已知内置 key | 允许从现有内置选项中选择；必须再通过严格预览才能创建 |
| 已返回空目录/兼容回退 | 已保存自定义 key | 保留原值，显示“暂时无法确认”；可刷新或主动重选内置项；确认前禁止创建 |
| 已取得非空目录 | 当前可选内置项或未归档自定义项 | 使用 `useStatusOptions` 的可选集合与目录 entry 判断，通过预览后可创建 |
| 已取得非空目录 | 已归档项或未找到的自定义 key | 显示失效或未确认的准确原因；保留值，要求刷新/重选 |

仅有内置回退时可显示“当前显示内置状态，可刷新获取自定义状态”。是否为内置 key 使用已有 `ALL_STATUSES` 等定义，不能手写第二份名单。验证门槛针对当前选择，而非机械要求原始目录数组必须包含所有内置 key。

## 3. 数据与请求边界

### 3.1 必须修复的状态目录作用域

当前 `issueStatusListOptions(wsId)` 的缓存键包含空间 ID，但 `queryFn` 调用 `api.listIssueStatuses(true)`，没有给 HTTP 请求传空间 ID。`WorkspaceSlugProvider` 只提供 React 上下文，不设置 API 的全局工作空间镜像。因此在账号级协作页面中，状态目录可能缺少空间头或使用环境中的旧空间。

最小改法：

```ts
listIssueStatuses(
  includeArchived = false,
  options?: { workspaceId: string; signal?: AbortSignal },
): Promise<ListIssueStatusesResponse>
```

复用 `workspaceRequestInit(options)`；`issueStatusListOptions(wsId)` 的 queryFn 将 `{ workspaceId: wsId, signal }` 显式传下去。保留 `withQueryAccessBoundary`、现有缓存键及 select，不通过 `setCurrentWorkspace` 修复请求。旧直接调用的默认语义保留；从查询入口发出的请求统一使用显式空间。

需有传输层测试：环境默认空间 A、查询目标 B 时，实际 `X-Workspace-ID` 必须是 B，且 `X-Workspace-Slug` 必须清空，因为服务器优先解析 slug；环境无空间时也一样。现成 `workspaceRequestInit` 已同时处理两个头。仅断言 Query key 不足以证明正确。

### 3.2 创建预览的确认语义

现有预览参数和请求形状继续使用：

```ts
api.previewIssueTrigger(
  { isCreate: true, assigneeType: "agent", assigneeId, status },
  { workspaceId, signal, requireValidResult: true },
);
```

`requireValidResult` 为本次拟新增的可选调用策略，默认 false。它用于需要凭预览决定能否提交的本表单，不能悄悄改变所有预览消费者。

原因：当前 `IssueTriggerPreviewSchema` 对缺失 `total_count` 默认 0，API 格式错误 fallback 也返回零。UI 无法区分真实“不触发”和解析失败。只改提示样式会延续这一歧义。

实施方式：在 API 边界为确认模式使用必填 `total_count`、`triggers` 的 schema，允许额外字段，计数为非负整数并与 `triggers.length` 一致；使用 `parseWithFallback<ValidPreview | null>(..., null, ...)`。解析失败转为查询错误，表单显示重试并禁止提交。网络 JSON 不能绕过 schema 强转。普通模式保持现有兼容策略；不新建端点，不复制 HTTP 发送代码。

新建任务预览尚无已保存的 issue ID，因此不能要求触发项的 `issue_id` 是非空 UUID。保留既有附加字段兼容；若返回 `blocked`，保留合法阻止信息，格式异常不能静默丢弃后变成“不会执行”。

该严格策略不代表预览与写入原子一致。服务端在创建时仍重新校验；界面必须用“按规则触发”，不能把预览当作已执行确认。

### 3.3 状态机与文案

优先级从高到低：

| 预览状态 | 判定 | 表现 / 创建动作 |
| --- | --- | --- |
| 未就绪 | 未选择可用空间/智能体，或状态目录未确认/选择失效 | 选择指引；禁止创建 |
| 加载中 | 当前参数查询尚未返回或正在刷新 | 正在确认；禁止创建；不展示前一参数的成功结论 |
| 无法确认 | 网络/服务端/确认模式解析错误 | 错误与“重试预览”；禁止创建 |
| 受阻 | 有有效 `blocked` 信息 | 清晰说明当前不会触发；仅使用已映射原因，未知原因使用通用提示；建单资格按现有服务端规则，不额外发明禁止条件 |
| 暂不触发 | 有效预览 `total_count === 0` | 只创建任务，暂不触发智能体；其他条件满足可创建 |
| 会触发 | 有效预览 `total_count > 0` | 将按普通任务规则触发；提示时间取决于运行环境和排队；其他条件满足可创建 |

当前服务端只在非创建的预览分支返回 `blocked`，本场景的受阻行是响应扩展防护，不要求增加后端能力。将来若收到该信息，不能忽略，也不要直接显示 `reason_code`。对本表单的单任务预览，`blocked` 与触发列表同时非空时按无法确认处理并允许重试，不实现批量触发结果的归属算法。

Query key 继续包含账号/API scope、目标 workspace ID、agent ID、status。保留 AbortSignal；不使用上一组参数的 `placeholderData`。最终 create handler 应重查当前可提交条件，避免只依赖按钮 disabled。

## 4. 表单、草稿与锁定

- `PersonalWorkCreation` 继续拥有工作空间选择、请求恢复和 `WorkspaceSlugProvider`。
- `PersonalWorkCreationFields` 仍按 workspace ID 作为 key；只在空间身份变化时重挂载，不因查询刷新、搜索、状态变更而重建整个表单。
- 原有 `PersonalWorkForm`、持久化 key、请求 ID、确认后导航及重复任务处理不变。
- 切换空间时关闭旧选择面板；A/B 草稿分别恢复，不能把 A 智能体或自定义状态写入 B。
- 正在创建或存在未确认的创建请求时，禁止切换会改变提交意图的字段；重试继续使用原请求内容。
- 工作空间从最新可用目录消失时显示不可用提示，保留已保存草稿；不自动选择列表第一项。

## 5. 文件边界

| 文件 | 计划职责 |
| --- | --- |
| `packages/views/collaboration/personal-work-workspace-picker.tsx`（新增） | 组合现有组件，展示工作空间搜索选择 |
| `packages/views/collaboration/personal-work-issue.tsx` | 布局、状态前置、锁定、目录与预览反馈 |
| `packages/views/issues/components/pickers/status-picker.tsx` | 可选行说明接口，默认行为不变 |
| `packages/views/locales/{en,zh-Hans}/collaboration.json` | 本表单文案和可访问名称 |
| `packages/core/api/client.ts`、`schemas.ts` | 显式状态目录空间参数、预览确认模式 |
| `packages/core/issue-statuses/queries.ts` | 将目标空间与取消信号传入实际请求 |
| 对应测试与两份 personal-work E2E | 验证数据、键盘、草稿、创建与恢复 |

`QuickCreateActorPicker`、`WorkspaceAvatar`、`PropertyPicker`、`packages/ui` 的全局样式以复用为主。发现它们需要改动时先证明现有接口不能完成局部适配，再扩大范围。

## 6. 风险与处理

| 风险 | 处理 |
| --- | --- |
| 状态缓存键正确但请求发错空间 | 先完成显式请求作用域测试和修复 |
| 异常预览被解释成不会执行 | 仅本表单启用确认模式；缺失与格式错误覆盖 API 测试 |
| 状态目录 fallback 空数据被误读为真实空目录 | 按 §2.2 判定：已知内置项可经严格预览后创建；未确认自定义项可重试，不能断言已删除 |
| 扩展共享 StatusPicker 影响普通任务 | 默认关闭行说明；跑现有样式、颜色和键盘测试 |
| 视口变窄后按钮不可达 | 使用真实编译样式与实际滚动容器测量，不用 class 断言代替 |
| 旧 Desktop 对接旧服务端 | 保留可选能力入口；确认预览不可用时降级为明确的无法确认，而非伪造成功 |

## 7. 未采用的方案与回滚

- 不采用 B/C：用户已明确选择 A。
- 不把状态改为执行开关：完整状态目录与执行规则不等价。
- 不硬编码七个状态：自定义状态、归档和分类应以目标目录为准。
- 不修改全局当前空间解决账号页请求：会影响其他标签页、缓存和持久化范围。
- 不直接复制原型：其 API 与状态数组是示例。

可将数据正确性修复与 UI 改造分开提交。UI 回滚保留此前的智能体选择优化；数据修复若独立验证成立，可独立保留。没有数据库迁移或草稿格式迁移。
