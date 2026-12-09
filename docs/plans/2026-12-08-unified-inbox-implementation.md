# 统一收件箱：研发任务与验收计划

日期：2026-12-08；实施：2026-12-09。状态：T0–T8 全部完成并通过双端生产 E2E 与视觉终验。实际命令和结果见[交付验证](2026-12-09-unified-inbox-acceptance.md)。

需求：[需求说明](2026-12-08-unified-inbox-requirements.md)。设计：[技术方案](2026-12-08-unified-inbox-design.md)。最终对照：[UI 一致性核对](2026-12-08-unified-inbox-ui-review.md)。

## 1. 执行顺序

```text
T0 契约与范围确认
 ├─ T1 服务端入口与协作定位窗口 ─ T3 Core schema / 定位 / 缓存
 └─ T2 普通收件箱及详情的空间范围改造
              T2 + T3 ─ T4 双端账号路由与兼容
                          ─ T5 顶部切换界面
                          ─ T6 全入口 / 实时 / 历史衔接
                          ─ T7 集成及视觉验收
                          ─ T8 文档、规范与交付
```

T1 与 T2 在契约稳定且文件所有权明确后可并行。T4–T6 对共享导航、侧栏、页面的修改有依赖，按顺序集成；不得各自复制一个壳再合并。

这是一项完整交付。分批提交便于评审和回退，但不能只隐藏协作通知入口就宣称完成。

## 2. 任务清单

### T0：固定契约、回归基线与文件所有权

- [x] 确认 PRD 第 7 节默认规则。
- [x] 记录执行基线 commit，重查未提交改动及同目录并行工作。
- [x] 与已有“收件箱消息置顶”规划对齐文件边界，不代替它决定产品行为。
- [x] 固定 AccountInboxDestination、entry response、协作窗口模式、时间决胜顺序。
- [x] 整理普通 Inbox 的详情请求闭包清单和受影响 platform 消费者。
- [x] 读取 relevant Core/Views/Web/Desktop/Server specs，建立真实 implement/check 上下文条目。

**交付：** 经评审的 PRD/design/implement、请求清单、测试映射。进入 Trellis 正式任务时将这些文档作为唯一规划来源或一次迁入任务目录，避免维护两份分叉方案。

**完成条件：** 用户确认最新方案；任务创建和执行授权符合当前工作流；尚未验证的产品默认不被当作已批准事实。

### T1：服务端入口摘要与协作定位窗口

**范围：** `server/internal/handler/`、`server/internal/service/`、`server/pkg/db/queries/`、生成代码及 `server/cmd/server/router.go`。

- [x] 在账号路由组注册 entry，去除环境 workspace header 依赖，校验真实账号与所选空间成员资格。
- [x] 一次只读事务读取两来源的有效 count、oldest_unread、newest_active；普通先分组再判 unread，正确处理到期提醒。
- [x] 复用协作权限投影和 `informationReadFence` 读后权限检查，禁止为了复用 `ListNotifications` 再开启第二个独立事务。
- [x] 增加 anchor/position/newer_cursor 列表模式、版本 marker、双向有界查询及方向校验；正式窗口刷新使用稳定 position。
- [x] 约束首次 anchor 不可用错误：自己的记录不符合筛选可返回 409；不存在或他人记录统一资源拒绝，不泄漏存在性。已建立窗口的 position 读取允许原 anchor 离开筛选，不持续返回 409。
- [x] 查询计划与耗时检查后才决定索引；无需求不加表、不加索引。
- [x] SQL 变化运行 sqlc，覆盖真实数据库 handler/service 测试。

**验收：** A2–A4、A8、A11；120 条协作未读时直接定位真实最早项；分页新旧两向无重复遗漏；不存在从头串行读全部记录的流程。

### T2：普通收件箱与任务详情显式绑定空间

**范围：** `packages/core/inbox/`、`packages/core/issues/`、`packages/core/api/client.ts`，以及从普通 Inbox 详情可达的共享 hooks 和组件。

改造前先列清理计划，并运行/补充能锁住原行为的针对性回归测试。

- [x] Inbox read/unread/archive/unarchive、详情、评论、附件、状态、成员、项目、反应、关注、执行、批量操作、稍后提醒逐项审计。
- [x] 读取与写入绑定调用时捕获的 wsId；缓存 key 与真实 HTTP workspace 一致。
- [x] `useWorkspacePaths()` 等 route-only 假设改为所选来源显式路径，或接受现有明确空间参数的 adapter。
- [x] 可保留局部 WorkspaceIdProvider 作为视图上下文；禁止设置全局 workspace mirror 来兜底。
- [x] 请求途中切换 workspace/Server/viewer 后，不允许回执污染新面板。
- [x] 保留普通页面消费者的现有菜单、自动已读、手动未读、提醒保护、精确评论定位与草稿。

**验收：** A5、A7、A9–A11；全局 mirror 为 null 时所有普通面板请求仍正确；两个空间中的相同操作不能互串。

**回退点：** 此阶段保持原页面可独立工作，尚不切换正式导航。

### T3：Core 入口规则与协作页链

**范围：** `packages/core/inbox/`、`packages/core/collaboration/`、`packages/core/paths/`、必要的 API schema/client。

- [x] 新 endpoint 加入账号私有请求识别、凭证和日志脱敏路径。
- [x] 版本、空间、view、anchor、候选状态与 count 的 schema 一致性校验。
- [x] `attention_order` 使用精确整数比较；确定同时间来源与 ID 决胜顺序。
- [x] 纯函数实现单边未读、双边未读、无未读、有消息/全空的目的地决策。
- [x] 入口 intent 一次消费、用户操作取消、身份切换取消；陈旧目标仅在定位提交前最多重算一次，提交后不再自动换目标。
- [x] 协作窗口 `getPreviousPageParam`、方向页链验证、UUID 去重及 position 独立 query key；首次定位缓存和正式窗口缓存分开，刷新按稳定中心重建页链。
- [x] 关键协议缺失时 unavailable，不从旧第一页近似最早。
- [x] 普通分组代表和评论锚点选取统一为精确 `(created_at DESC,id DESC)`；不得用 JS Date 毫秒截断后的相等判定代替数据库微秒顺序。保留原评论锚点补齐逻辑，覆盖同毫秒不同微秒且 ID 排序相反的 fixture。

**验收：** A2–A4、A6、A8、A11；规则矩阵在纯函数/API边界层各有唯一归属，不用多个 DOM suite 重复同一矩阵。

### T4：Web 与 Desktop 账号路由

**范围：** 账号路由 union/builder/parser；`apps/web/platform/`；`apps/desktop/src/renderer/src/platform/`；既有 tab-store/coordinator 与必要 Main/preload 路径打包。

- [x] 新 `/account?view=inbox` 分支复用现有 account scope，不加入工作台查询的 `AccountView`。
- [x] 旧 workspace inbox、account notifications 目的地一次 replace 到新壳，保留筛选/通知/任务/fragment。
- [x] source/workspace/filter/selection/window position 纳入 memento key；完整 query+hash 同次提交。
- [x] 切入账号页在子节点工作前清空 workspace mirror，防止出站 workspace layout 回写。
- [x] 桌面标签标题、图标、历史索引、关闭和重启恢复正确；通知目标不进入任务 popout。
- [x] 零 workspace、pending、failure 与正常登录/密码/首次 onboarding guards 独立处理。

**验收：** A7、A8、A11；两端实际路由测试通过，新旧链接得到同一规范目的地。

### T5：顶部切换 UI

**范围：** `packages/views/inbox/`、`packages/views/collaboration/notifications-page.tsx`、共享侧栏及中英文文案。

- [x] 提取两个来源的内容面板，统一一个页头和两个顶部标签；不嵌套原页面标题。
- [x] 完整/精简/折叠侧栏只保留一个通知入口；保留“协作”业务入口。
- [x] 顶部独立未读数、一级提示点、来源范围及空间选择器。
- [x] 普通全部/未读/稍后/归档与高级筛选、全部既有批量操作保留；协作保留原筛选和显式处理能力。
- [x] 一次性定位 target，普通虚拟列表通过索引定位，协作通过 anchor 窗口定位；不改变最新优先排序。
- [x] 旧筛选临时旁路提示及恢复；隐藏面板不运行自动已读。
- [x] 跨页窗口的顶部“加载更新消息”、底部“加载更早消息”；prepend 保持阅读位置。
- [x] 初始/刷新/翻页错误、空态、权限失效、窄屏返回和键盘焦点恢复。

**验收：** A1、A5、A8–A10、A12；逐行核对 UI review，不照搬示例中的假数据和说明性页脚。

### T6：全入口、实时与历史整合

**范围：** sidebar/navigation model、工作台通知链接、搜索/快捷键、系统通知桥接、realtime、help/page-guide 和文档标题。

- [x] 侧栏显式进入创建新 intent；手动来源链接、通知深链与历史恢复不创建自动 intent。
- [x] 搜索在有效空间下保持可达，快捷键和修改键/中键导航目标正确。
- [x] 普通及协作事件更新所属 Query 和入口摘要，后台不导航。
- [x] 审计依赖 `getCurrentWsId()` 的普通任务更新处理器；账号 scope 也能按明确 payload/wsId 更新当前详情。
- [x] 复用已有账户 WebSocket 和订阅所有者，避免双连接、重复 mutation 或双计数。
- [x] 验证 account 页面中的 other-workspace unread-summary 旧中间件约束；如需使用，显式传入有效成员空间，不能阻塞零空间账号。
- [x] 更新帮助内容，说明范围、计数、自动定位和两个来源不同的已读行为。

**验收：** A6–A8、A11；消息产生、重连、另一客户端处理和权限撤销均不抢当前选择。

### T7：端到端、可访问性与 UI 验收

- [x] 当前用户在两个空间加一个外部协作任务的真实 fixture；普通多行同任务、不同微秒时间、120 条协作通知、snooze 到期、失权记录。
- [x] 新鲜进入、手动来源/消息、在途切换、返回、重启、OS 深链、跨页定位均验证实际 URL/行 ID/详情 target，不仅看标题。
- [x] 最早协作项已读/归档后，在 mutation 失效、定时/聚焦/重连刷新、切回标签及 Back/Forward 下不持续报 409、不另选目标；失权时清除详情私有内容。
- [x] 生产构建 Web；真实 Electron 独立 profile。服务端 DB 测试和 UI fixture 使用不同的受控数据库。
- [x] 1024/1440 宽屏、375 窄屏及 200% 缩放；中英、浅深色；键盘选中行、操作菜单和返回焦点。
- [x] 截图对照顶部切换布局；确认只新增必要状态和分页导航，未变成侧边分类或双区概览。
- [x] 对故障态和无权限态确认没有 read/archive 意外请求、没有私有详情请求/订阅。
- [x] 运行受影响包的 lint/typecheck/tests 和服务端静态检查，保存命令、基线和结果。

**验收：** A1–A12 全部有证据；预览和 synthetic data 不能替代真实服务端与双客户端证据。

### T8：规范、文档和交付

- [x] 更新账号导航、协作通知、全局导航和 Inbox snooze 中受影响的执行契约。
- [x] 核对内置帮助 bundle 与其生成来源；涉及已公开行为的源文档同步。
- [x] 汇总变更、删去的重复页壳、验证范围和未覆盖平台。
- [x] 按原子变更组织提交，遵守 Conventional 意图行及 Lore trailers；不得夹带其他工作。
- [x] 任务完成后记录实现/验收证据并按 Trellis 流程归档。

## 3. 验证命令

以下是实施验证的命令入口；实际运行批次、基线失败和未覆盖范围以[交付验证](2026-12-09-unified-inbox-acceptance.md)为准，不将本清单视为全绿证明：

```bash
pnpm --filter @multica/core test
pnpm --filter @multica/views test
pnpm --filter @multica/web test
pnpm --filter @multica/desktop test
pnpm typecheck
pnpm lint
pnpm knip
make test
```

服务端代码变化另在 `server/` 运行 `go vet ./...`；SQL 变化运行 `make sqlc` 并确认生成差异。迭代先运行命名的目标 suite，通过后根据影响范围运行上面的完整包检查。

已新增 E2E：`e2e/unified-inbox.spec.ts`，包含 Web 与真实 Desktop 项目；复用现有 `collaboration-notifications-page.spec.ts`、`global-scope-navigation.spec.ts`、Inbox 现有测试和 native fixtures。实际文件名以实现时归属确认，不重复覆盖已有 canonical 矩阵。

必须显式选择本任务环境名称，用该环境 API/数据库执行。当前同 checkout 有多个已注册环境，不能直接运行未指定名称的 `make status` 后猜测服务归属，也不能停掉他人的预览环境。

## 4. 风险与交付检查点

| 检查点 | 通过依据 | 未通过时 |
| --- | --- | --- |
| G1 协议正确 | 服务端全量候选、页链、权限与 schema 测试 | 不进入 UI 集成 |
| G2 普通请求范围安全 | 完整请求清单、账号镜像 null、双空间读写回归 | 不挂载账号普通面板 |
| G3 导航与自动定位稳定 | explicit/history/manual/fresh entry 矩阵与双端证据 | 不移除旧入口呈现 |
| G4 UI 与能力一致 | UI review 全部落实，原操作无退化 | 修复后再发布客户端 |

新增能力通过 additive API 先行上线，客户端最后切换。回退只回退代码和入口，不重置用户通知状态；已部署的读取扩展可保留到后续清理。
