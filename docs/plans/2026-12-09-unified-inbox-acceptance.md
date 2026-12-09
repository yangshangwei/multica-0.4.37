# 统一收件箱：实现与验收记录

日期：2026-12-09。状态：T0–T8 全部完成，已通过生产 Web 与真实 Electron 双端集成及视觉终验，按白名单提交交付并归档。以下已知基线限制与未覆盖范围如实保留。

## 基线与范围

- 分支 `codex/unified-inbox`；实施基线 `c6f75f891`（`feat(inbox): keep important conversations pinned across devices`）。置顶已经提交，属于保留能力，不计为本任务成果。
- 用户批准 2026-12-08 的需求、技术方案、研发拆分和 UI 核对稿，包括需求第 7 节默认规则；采用顶部切换版。
- Trellis 任务 `.trellis/tasks/12-09-unified-inbox`，T0–T8 沿既有方案推进；未合表、迁移历史、双写、新增导航 scope/store、引入依赖或修改原生 Mobile。
- API/浏览器 fixture 使用独立数据库 `unified_inbox_api_20261209`，API 18080、Web 13000、Desktop renderer 5174。Go DB 测试另用独立受控数据库，未对 UI fixture 库执行测试包。
- 同 checkout 原有 `docs/research/` 留给原规划工作，不作为本任务代码成果。未推送、合并、部署或发布。

## 实现落点

| 层 | 主要文件 | 结果 |
| --- | --- | --- |
| Server | `server/internal/{handler,service}/unified_inbox.go`、`collaboration_notification_window.go`、`server/pkg/db/queries/inbox_entry.sql` | 完整候选、同一事务快照、精确时间、稳定窗口与读后权限 fence |
| Core | `packages/core/inbox/{entry,time-order,realtime}.ts`、`api/inbox-entry-schema.ts`、`collaboration/notification-window.ts` | 一次性定位、旧协议安全降级、方向页链与现有实时订阅 |
| 普通详情 | `packages/core/hooks/use-session-mutation.ts`、API/Issue/Inbox queries/mutations、上传和详情闭包 | 调用时捕获 workspace/身份，显式 HTTP 范围，旧回执不污染新身份 |
| Views | `packages/views/inbox/unified-inbox-page.tsx`、普通 Inbox、协作面板、侧栏 | 单入口、顶部标签、各自计数和来源、旧能力复用 |
| Web/Desktop | 两端 `platform/account-workbench-route.tsx`、navigation、Desktop routes/tab/window | `/account` 单账号 scope/tab、旧链接转换、历史/深链/恢复 |
| 帮助 | `packages/views/help/`、中英文 locales、`apps/docs/content/docs/inbox*`、生成 bundle | 统一入口和两种已读方式说明，共用一份帮助内容 |
| 规范 | `.trellis/spec/server/unified-inbox.md` 及五层索引、账号/全局导航/通知/提醒规范 | 可执行签名、错误矩阵、时间和状态归属、测试断言 |

实现保留既有两个面板并提供 embedded 模式，统一标题和来源切换；没有复制另一套消息存储、工作空间镜像或独立收件箱状态仓库。协作首次 anchor 与稳定 position 采用不同 Query identity；普通任务时间线在账号页仍以明确 workspace 标识更新。

独立检查修复了同任务历史返回提前恢复错误 offset，以及离开当前页面时迟到自动定位覆盖新导航的问题。导航尝试同步取消沿现有 NavigationProvider 实现，已提交的 navigationKey 继续服务历史和焦点语义。

## 已执行检查

| 检查 | 证据 | 结果 |
| --- | --- | --- |
| Core 完整 Vitest | `/tmp/unified-core-final.log` | 381 文件、5,279 项通过；后续通知路由 fixture 定向 4 项通过 |
| Views 完整 Vitest | `/tmp/unified-views-final.log` | 658 文件、8,376 项通过；后续导航、旧路由、UI 修正另有定向回归 |
| Desktop 完整 Vitest | `/tmp/unified-desktop-final.log` | 109 文件、1,362 项通过；后续通知桥接 24 项通过 |
| Web 完整 Vitest | `/tmp/unified-web-full.log` | 36 文件中 35 通过、1 失败；326 项通过、1 项基线字号规则失败 |
| Docs Vitest | `research/platform.md` | 10 文件、64 项通过 |
| Server DB 定向 | Trellis `research/server.md` 与其私有运行日志 | Handler 71、Service 17、Router 8 个 named pass；0 fail/skip |
| Server 构建/静态 | `go build ./...`、`go vet ./...` | 通过 |
| SQL 生成 | `make sqlc` | 已生成并审查 |
| 查询计划 | Trellis `research/server.md` | 10,000 行 fixture；普通全量分组约 187ms，协作最早约 1.4ms；未新增索引 |
| 普通详情闭包 | Trellis `research/workspace-request-audit.md`、`workspace-scope.md` | 显式请求、身份回执、上传与受影响 fixture 回归通过 |
| 平台与帮助 | Trellis `research/platform.md` | 定向双端路由、窗口、帮助测试通过；文档构建 106 页，157 生成文件逐字节一致 |
| 生产 Web / 真实 Electron | `e2e/unified-inbox.spec.ts`（`/Volumes/artisan/dev-cache/tmp/unified-inbox-20261209/final-e2e-20261209-2202`） | **通过（2 passed, 42.3s, 0 retries）**：Web 21.1s、真实 Electron 19.4s，涵盖 120 条跨页最早定位、已处理稳定窗口、双空间请求隔离、撤权清理零重复请求/订阅、进程重启与原生深链、高级筛选旁路恢复、中英/明暗/375 200% 缩放及键盘焦点恢复 |
| 最终 UI 对照 | `research/ui-verdict.md` Iteration 2 与 38 张双端最终截图 | **通过（96/pass）**：窄屏单侧栏触发器、协作详情可见返回按钮、320px 嵌入式筛选栏防裁切换行、中英/深浅/200% 缩放均符合顶部切换终稿 |
| 类型检查 | `pnpm typecheck`（最新改动后全仓复验） | 9/9 包通过（`@multica/core`、`@multica/views`、`@multica/web`、`@multica/desktop`、`@multica/docs`、`@multica/ui`、`@multica/plugin-sdk` 等 0 error） |
| ESLint | 受影响包及最终修改文件定向检查（`queries.ts`、`collaboration.ts`、`inbox-page.tsx` 及测试） | Core/Views/Web/Desktop 0 error；Views 28、Desktop 1 个既有 warning；Docs 没有独立 lint 脚本 |
| Knip | `/tmp/unified-knip.log` | 未通过；逐项核对为既有基线问题，见下文 |

较早全量运行中的失败、构建身份拒绝和 E2E 失败保留日志，不以定向通过替代完整套件结果。最终 Web/Electron 仍在验收；以下层级映射不能提前解读为完整产品签收。


## A1–A12 证据归属

| 项 | 已运行的规则与回归证据 | 真实产品验收范围 |
| --- | --- | --- |
| A1 | Sidebar 不同模式的单入口；共享顶部标签、独立 count 与来源范围 | 双端 E2E 核对唯一 `Inbox` 入口、双标签及各自计数、窄屏单 sidebar trigger 与无重复 PageGuide（通过） |
| A2 | Core entry 和统一页面覆盖普通独有、协作独有、两类同时未读；确定唯一目的地 | 双端 E2E 实测双边未读（协作更早）与工作空间单边未读新鲜进入；其余组合由纯函数/组件层覆盖（通过） |
| A3 | DB 完整候选与双向窗口；Core 页链及响应校验 | 双端 E2E 实测 120 条真实协作通知直达真实最早行、在视区内高亮选中、聚焦具体评论并出现 `Load newer messages`，无连续 cursor 扫页（通过） |
| A4 | `TestUnifiedInboxEntryRepresentativesPrecisionSnoozeAndIsolation`；Core `queries.test.ts`/`entry.test.ts` 的微秒、代表、评论锚点与决胜 | 提醒到期/未来、独立通知、同时间不在新 E2E fixture 中；由真实 DB 和 Core 覆盖 |
| A5 | 普通打开即已读且不换目标；协作显式写入；DB position 在原项已处理后仍有效 | 双端 E2E 实测协作显式已读/归档/刷新/来源切换/历史往返保持稳定 position 与详情且 0 次 409、普通自动已读收敛计数（通过） |
| A6 | intent 一次消费、至多一次提交前重算、身份/导航竞争；最终独立导航复核 | 双端 E2E 实测延迟 entry 下手动切来源胜出、真实 WS 撤权与新通知不抢选择；未主动断网重连（通过） |
| A7 | legacy/adapter/同任务 draft 与 scroll 组件回归；Main/preload 路径校验 | 双端 E2E 实测 Web 历史/窄屏返回与真实 Electron 进程重启恢复及原生深链；实际输入草稿与精确 offset 由组件测试覆盖（通过） |
| A8 | Core/组件覆盖无未读、仅一类 active、空态、无 workspace、未知/错误、旧协议手动浏览 | 未把这些边界矩阵全部重复为真实客户端操作 |
| A9 | 普通面板测试证明 bypass 不改保存偏好，恢复后保持 URL 目标与详情 | 双端 E2E 实测新鲜进入临时绕过 `Status=Done` 高级筛选、展示 `Restore filters` 并在恢复后保留已存筛选偏好（通过） |
| A10 | Core/Views/DB 覆盖原读写、归档恢复、批量、提醒、撤销、失败回滚和不额外导航 | 双端 E2E 实测协作 read/archive 与普通批量菜单键盘打开/Escape 焦点恢复；其余批量/提醒写操作由 Core/Views/DB 覆盖（通过） |
| A11 | 真实 DB recipient/membership/projection/fence，Socket 订阅及投递复查；Core 明确空间与身份回执隔离 | 双端 E2E 实测双空间 HTTP headers、真实撤权事件清除私有详情且 404 后零私有 GET / 零 2xx / 零重复 `subscribe`（通过） |
| A12 | 两端共享 UI 与平台组件测试 | 双端 E2E + 38 张真实截图（1440/1024/375、en/zh-Hans、light/dark、Electron 200% 缩放、键盘焦点恢复）通过终审（96/pass） |

## 基线失败与实际限制

Web 全量的唯一失败是 `app/type-scale.test.ts` 对 onboarding 两条 `font-size: clamp(...)` 的检查；`packages/views/onboarding/steps/step-welcome.module.css:127,452`、测试规则、tokens 与配置均与 `c6f75f891` 逐字节一致。未改动或放宽该检查。

Knip 未通过：10 个未使用文件、1 个未使用开发依赖、6 处未声明依赖和 1 条配置提示。已逐项核对文件、依赖清单、配置及引用，均来自未改动基线；没有另建基线 checkout 完整重跑 Knip。明细在本地 Trellis `research/baseline-checks.md`，这些失败没有被表述为通过。

- Go 执行的是受影响 handler/service/router 的独立真实数据库定向套件与 realtime 测试、全模块 build/vet；没有运行完整 `make test`。
- 原生 Mobile 不在本次范围。真实 Electron 使用独立 profile、生产 renderer/preload 和实际 Main 路由/IPC 函数的受控壳；daemon、安装与更新生命周期有 fixture 替代，不代表打包安装器或完整生产 Main 启动验收。
- A4/A8/A10/A11 的部分矩阵由更合适的 DB/Core/组件层证明；不宣称所有操作均在双端人工逐项执行。没有单独进行屏幕阅读器、不同操作系统和生产规模容量验收。
- 查询计划使用单次 10,000 行 fixture：普通精确分组约 187ms、协作最早项约 1.4ms。它证明查询形态，不是生产容量承诺；大普通收件箱的全量分组成本需上线前结合真实数据观察。
- `.trellis/` 和 `.omx/` 被项目及本地 Git 配置忽略；规范和任务日志保留在本地，供版本交付使用的行为、证据与限制同时保存在本 `docs/plans/` 文档中。
