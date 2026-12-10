# Multica 官方近期发布调研（截至 2026-12-06）

来源：官方 GitHub Releases API、官方 PR 说明与 main 提交。日期按亚洲/上海时区；这不是运行验证。稳定发布最新为 [v0.14.1](https://github.com/multica-ai/multica/releases/tag/v0.14.1)，2026-12-04。主线分析范围为 2026-11-03 至 2026-12-04 的 12 个 release 条目。


## 面向当前本地分支的结论

优先吸收安全与执行可靠性，再减少用户跟踪 Agent 的负担，最后扩展跨模块能力。具体建议顺序：

1. Agent 敏感配置静态加密、密钥轮换和委托链权限收敛。
2. 任务领取响应丢失后的立即且有界重投、过期处理器防护、网络断流分类。
3. 自动化准入解释、等待重试状态、Webhook 历史诊断。
4. 查询刷新合并、隐藏页面停刷、工作空间范围内的查询成本。
5. 有护栏的团队成员直接交接，以及 stage 与 blocker 的清晰分工。
6. 面向人与 Agent 的 Workspace Docs，连同版本、冲突和部署合同一并设计。

这里的“优先”是结合本地实现后的工程判断，不是官方路线图，也不代表已发现线上故障。

## 版本主线

| 发布 | 新增/产品变化 | 可靠性与性能变化 |
|---|---|---|
| [v0.8.0 · 11/03](https://github.com/multica-ai/multica/releases/tag/v0.8.0) | 两级导航（rail + space panel）与保存视图重整；Inbox Needs action/Activity 分区；workflow CLI；桌面按工作区开独立窗口；runtime-wide concurrency limit | shutdown 中断任务重试、Claude continued worktree 会话恢复。PR 名为 “multica 1.0 part 1” 是界面重整项目名，版本仍为 0.8.0 |
| [v0.8.1 · 11/06](https://github.com/multica-ai/multica/releases/tag/v0.8.1) | Skills 版本历史与恢复；agents 可读取 saved view 的任务；watchdog 设置持久化 | 聊天历史/agent 工作历史虚拟化；图片保留尺寸后懒加载；取消 worktree add 后恢复孤立 checkout；runtime 切换后推动待办任务 |
| [v0.8.2 · 11/10](https://github.com/multica-ai/multica/releases/tag/v0.8.2) | 私有项目和成员管理；Connected Apps 团队账号、agent 级 app 与确认；issue 环境入口；deliverable 固定最新版本链接 | 空闲 chat build cache 清理；旧 401 不覆盖新会话；Qoder GitHub App 单仓库短期令牌 |
| [v0.9.0 · 11/13](https://github.com/multica-ai/multica/releases/tag/v0.9.0) | 在 issue 侧栏启停/重启环境、读日志和切换桌面窗；每次 run 的 context receipts；可选 chat acceptance receipts；主题 registry；聊天回复批注 | 私有项目保护补到间接引用、后台 run、workspace-wide reads、autopilot/wakeup；Codex 缓存和本地 task home 过期回收 |
| [v0.10.0 · 11/16](https://github.com/multica-ai/multica/releases/tag/v0.10.0) | Inbox 按“轮到谁处理”组织、snooze、处理后前进；All Projects board/归档/私有项目成员访问；批量编辑更多字段；桌面设备端语音输入，默认关闭 | 通知按关系分层和降噪；Kiro throttling 分类；Windows 仓库缓存路径有界 |
| [v0.11.0 · 11/18](https://github.com/multica-ai/multica/releases/tag/v0.11.0) | Webhook payload 条件过滤；Chat Wakeups；微信扫码 IM channel；runtime 页面 Codex/Claude plan limits；默认不打断的 Chat steering；项目文件夹/商业能力边界 | Direct 任务等目录锁时释放执行容量；修复 claim delivery 与并发 chat send 死锁；长内容 issue 虚拟化；搜索无需渲染全部历史；侧栏折叠不重渲染时间线 |
| [v0.11.1 · 11/19](https://github.com/multica-ai/multica/releases/tag/v0.11.1) | 轻量 Workspace Docs、版本历史、正文搜索，初期受 docs_v1 flag 控制；CLI Inbox 管理；Free/Pro/Business 与试用 | Inbox 仅挂载可见行、预取目标 issue，通知仅保留最新 2,000 条；Markdown 解析复用、路由预取、桌面切 tab 基准与优化 |
| [v0.12.0 · 11/23](https://github.com/multica-ai/multica/releases/tag/v0.12.0) | Docs 人与 agent 实时共编；issue 描述实时协作；Docs 选中文本讨论；Apps hub、团队/个人账号、remote MCP OAuth；项目文档页、进度趋势与预测；Inbox 全部通知统一处理；CLI doc history/restore | Codex/Claude warm session pool、流式响应改进；runtime 忙时排队更新 CLI；skills --base-revision 拒绝过期写；issue 打开/图片缩略图/表格测量优化 |
| [v0.12.1 · 11/24](https://github.com/multica-ai/multica/releases/tag/v0.12.1) | CLI quick-action 管理；Inbox J/K/U 等分拣快捷键；workflow 按 status map 简报；动效整理 | UI focus ring 静态检查、导航/状态过渡打磨 |
| [v0.13.0 · 11/25](https://github.com/multica-ai/multica/releases/tag/v0.13.0) | Squad direct member handoff；issue blocked-by/blocking/duplicate Relations；Docs 讨论中 @agent；runtime 可见性列表编辑；Chat wakeup 调整时间 | 结束的 task token 拒绝；取消等锁遵守 context；daemon 终态报告不阻塞 health；部分失败恢复、私有项目/成员移除边界修补；聊天预览限长 |
| [v0.14.0 · 12/02](https://github.com/multica-ai/multica/releases/tag/v0.14.0) | Workspace Docs 正式向所有人开放；运行日志工具细节可见范围；agent 敏感配置静态加密/密钥轮换；访问白名单；完整键盘操作；autopilot deliveries CLI | run 身份最小权限、离职成员任务终止；Claude/Codex 回合结果误判修复；Qoder worktree resume；长 doc 布局优化 |
| [v0.14.1 · 12/04](https://github.com/multica-ai/multica/releases/tag/v0.14.1) | 无评论连续 run 折叠；Inbox bar 可隐藏；Docs 空状态；自助删号；评论全写路径 65,536 字符上限 | lost claim 有界即时重投；OpenCode/Bun 网络断流重试；snapshot/实时 refetch 降载；日志批写异步提交；完整 issue 编号点查；部分读请求去 replica |

日期注意：v0.12.1 官方 UTC 是 11/23 20:18，因此北京时间是 11/24。

## 已读 PR 支撑的重点借鉴（按工程价值，不按新鲜程度）

1. **把任务“已领取但未真正启动”纳入协议和状态机。** [#12061](https://github.com/multica-ai/multica/pull/12061) 描述丢失 claim 响应会造成 dispatched 假活；daemon 下一次领取带 held_task_ids，让服务端立即识别应补发的任务，并限制重投次数/持续时间。是低可见但高价值的可靠性设计，不能只靠 UI 重试或永久等待 stale timeout。
2. **实时刷新批处理与可见性控制。** [#12049](https://github.com/multica-ai/multica/pull/12049) 把远端事件改为标脏，约一秒一次合并 refetch、在途不重叠、隐藏 tab 暂存标记、当前用户编辑仍即时刷新。[#11938](https://github.com/multica-ai/multica/pull/11938) 同时修正 snapshot SQL 跨 workspace 扫描与 usage 事件错误触发生命周期查询。值得优先复制“减少事件→查询放大”的方法。
3. **Webhook 先用确定性规则筛选，再启动 agent。** [#9485](https://github.com/multica-ai/multica/pull/9485) 支持 payload path 与 equals/not_equals/contains/in/exists，同一行 AND、跨行 OR；在 ingress 与恢复 worker 使用同一规则；记录未触发原因与当时的实际值快照。节省无意义 agent 执行，也让自动化可解释。不是仅增加一个 webhook 接口。
4. **Chat 的承诺由平台持久化。** [#10770](https://github.com/multica-ai/multica/pull/10770)：条件触发、一次提醒、周期检查三类 wakeup；服务端观察任务/PR/人类回复；保持原聊天/IM thread 交付，用户可查看/取消，并设截止时间（wait/check 默认 24h、最大 7天；提醒最远 30天）。适合“做完告诉我”，别让 agent 通过空转轮询维持承诺。
5. **多 agent 直接交接，但保留领导者兜底。** [#11353](https://github.com/multica-ai/multica/pull/11353)：默认 leader 模式保留；direct 为可选；成员 receives role/roster/rules brief；成员直接 @下一成员只叫醒接手者；超过同两人3轮或24h20次handoff、失败等回领导者；结构化幂等 handoff activity。优先借鉴上下文、归属、限环和恢复，别只借鉴“多个 agent 同时跑”。
6. **人和 agent 共编必须有冲突语义。** [#11092](https://github.com/multica-ai/multica/pull/11092)、[#11168](https://github.com/multica-ai/multica/pull/11168)：Yjs/Hocuspocus live session；agent 局部 find/replace；旧全文以三方 block merge 合并，冲突拒绝并回传双方；版本归因与 task 链接；issue 描述 revision 独立于状态/指派。此实现初期为单 collab 副本，横向扩容需 Redis extension 或按 doc 路由，不能当作现成无限扩展方案。
7. **用测量来消除每轮冷启动和流式延迟。** [#11217](https://github.com/multica-ai/multica/pull/11217)：发现 Codex 每轮重启 app-server 带来 models/MCP/TLS/world_state 成本；warm session pool、Claude partial messages、启动前 telemetry 并行、模型列表 stale-while-revalidate、短 flush 间隔。PR 报告当时 cold respawn 增加约4.5–5.7s/turn，只是官方测试场景，不可承诺本地同等收益。Warm pool 带 kill switch，后续 0.13/0.14 的回合归属修复说明复用后需隔离旧事件。
8. **Inbox 从通知流变成“接下来该谁处理”。** [#10573](https://github.com/multica-ai/multica/pull/10573)、[#10770](https://github.com/multica-ai/multica/pull/10770)、[v0.12.0](https://github.com/multica-ai/multica/releases/tag/v0.12.0)：snooze、归档、处理后前进、自动归档和 Inbox Zero，结合正在运行的 agent 状态。比多加一个 dashboard 更直接减少人管理 agent 的负担。
9. **权限按完整委托链收敛，敏感配置生命周期化。** [#11790](https://github.com/multica-ai/multica/pull/11790)：runtime owner/agent owner/triggering/accountable member 取最低权限、离职撤权重新检查、配置静态加密和轮换。自托管是否启用加密依赖配置，不能声称升级后自动全量加密。详见[官方 Agent 配置加密说明](https://github.com/multica-ai/multica/blob/v0.14.1/docs/agent-secret-encryption.md)。

## 演进判断（分析，不是官方宣称）

v0.5–v0.7（9/18–10/30）已在做 issue 状态体系、进行中 steering、更多 agent runtime、单次 run 成本/日志、workflow 权限、PR 条件唤醒、claim 结构化决策。这表明 0.8 后的重点不是从零“加 agent”，而是逐渐形成“任务→执行→观察→交接→知识→自动化”的团队工作闭环。

- [v0.5.0](https://github.com/multica-ai/multica/releases/tag/v0.5.0)：状态类别升级、session 滑动过期、设计系统工作台。
- [v0.5.2](https://github.com/multica-ai/multica/releases/tag/v0.5.2)：对正在跑的 Claude/Codex 补充消息。
- [v0.6.0](https://github.com/multica-ai/multica/releases/tag/v0.6.0)：正常 composer 对运行 agent steering、本地搜索、side peek。
- [v0.7.0](https://github.com/multica-ai/multica/releases/tag/v0.7.0)：Qoder managed cloud runtime、claim 决策记录、workflow owner 权限、PR conflict wakeup。
- [v0.7.2](https://github.com/multica-ai/multica/releases/tag/v0.7.2)：指定 run 的 retry/fresh 与 agent 可发 steering。

适合本地项目的迁移顺序：先补执行可靠性和事件性能，再做 Inbox/自动化可解释性，然后引入 direct handoff、Docs 实时协作等跨模块能力。主题/动效、计费产品、更多 harness 接入可以按实际用户需求后排。不要把 v0.4.37→v0.14.1 当作可直接 cherry-pick 的一组孤立 UI 组件；尤其 Docs/权限/协作会涉及 migration、CLI、server、共享包和部署服务。

## 稳定发布与 main 的边界

截至 12/06，v0.14.1 后 main 上有：
- [#12085](https://github.com/multica-ai/multica/pull/12085)：issue 评论置顶，12/04 合并。
- [#12101](https://github.com/multica-ai/multica/pull/12101)：working-agent presence 读 replica，12/05。
- [#12105](https://github.com/multica-ai/multica/pull/12105)：wakeup due scan/check-watch PR sweep 读 replica，12/05。
- [#12116](https://github.com/multica-ai/multica/pull/12116)：doc 65,536 字符上限、较长既有 doc 不进 collab，12/06。
这些是 main 已合并、截至查询时尚未列入新 release 的变化。不能写成 v0.14.1 已具备。

## 容易误读的发布日志

- v0.8.0 含 PR review wakeup [#9839](https://github.com/multica-ai/multica/pull/9839)，同版有 [#9862](https://github.com/multica-ai/multica/pull/9862) revert；不能仅见 feat 标题就纳入已发布功能。
- v0.9.0 “captured file changes for each agent run” [#10459](https://github.com/multica-ai/multica/pull/10459) 同版被 [#10548](https://github.com/multica-ai/multica/pull/10548) revert；“update VCS tokens without rotating webhooks” [#10401](https://github.com/multica-ai/multica/pull/10401) 同版被 [#10416](https://github.com/multica-ai/multica/pull/10416) revert。
- Docs 从 0.11.1 flag 到 0.14.0 “for everyone” 是逐步 rollout。协同服务的可用性还依赖部署配置，不等于安装任一相关版本就启用实时共编。
- [#11961](https://github.com/multica-ai/multica/pull/11961) 的“异步提交”具体是仅 task message batch 的 PostgreSQL synchronous_commit=off，代价为数据库崩溃可丢最近已应答的 transcript batch（官方描述数百毫秒量级）；不应作为无代价的通用数据库提速方案。


## 本地核对：不能用目录名或本地 tag 判断与官方的差距

核对时本地 HEAD 是 `5502dd3517`，分支 `codex/collaboration-dispatch-split-dialog`。目录名为 `multica-0.4.37`，Web 包声明 `0.4.40`，Git describe 为 `v0.9.0-26-g5502dd3517`，但本地同名 tag 指向自定义提交，不能视为已完整同步官方 v0.9.0。现有 [上游吸收台账](../upstream-backports.md) 明确按功能选择移植，并保留本地产品、授权、生命周期等合同。

以下结论来自源码检索和局部阅读，未运行产品、数据库或行为测试。

| 能力 | 本地证据 | 建议 |
| --- | --- | --- |
| Runtime / Squad / 普通 issue stage | 已有 runtime handler、squad handler、leader briefing；`apps/docs/content/docs/squads.mdx` 描述普通 issue 的阶段屏障 | 不按全新功能重建，先对照新边界与故障场景 |
| 领取恢复 | `server/internal/service/task.go` 的 `RequeueTaskAfterClaimFailure` 已使用 `dispatched_at + claim_generation`；`ClaimTasksForRuntimes` 先回收 stale-dispatched | 未检索到 `held_task_ids`、`first_dispatched_at`、`DispatchDeliveryWindow`、`ErrClaimGenerationSuperseded`；优先对照 [#12061](https://github.com/multica-ai/multica/pull/12061) 的新恢复协议 |
| Agent 配置加密 | 集成凭据已有 `server/internal/util/secretbox/secretbox.go`；其注释明确暂不支持轮换。`server/internal/handler/agent.go` 创建路径直接序列化 custom_env/runtime_config 入库 | 这是可见差距，优先核对 [#11790](https://github.com/multica-ai/multica/pull/11790)，但不据此推断实际部署的全盘加密或外部密钥设施状态 |
| Webhook | `server/internal/handler/autopilot_webhook.go` 已有签名、过滤、限流和投递持久化 | 优先补齐“为什么没触发”、历史条件快照、CLI 诊断体验；不要重新做一套自动化引擎 |
| 实时刷新 | `packages/core/realtime/use-realtime-sync.ts` 已有前缀 debounce、流式消息合并、task aggregate debounce | 对照 [#11938](https://github.com/multica-ai/multica/pull/11938) 与 [#12049](https://github.com/multica-ai/multica/pull/12049)，重点看隐藏页面、请求竞争和 usage 事件的多余刷新 |
| Direct handoff | 未检索到 `handoff_mode` 或 `Squad Member Brief`；现有 WithHandoff 是向 leader 传递分派说明 | 官方 [#11353](https://github.com/multica-ai/multica/pull/11353) 的 peer handoff 是明确候选，不要把同名测试算作已经实现 |
| Workspace Docs | 本地 `server/internal/handler/docs.go` 和 `packages/core/docs/queries.ts` 主要是全部署共享的构建时帮助文档 | 不等于官方协作文档模块；需与本地知识、项目资源、任务产物明确边界 |
| 显式 blocker | server/internal、packages/core 未检索到 blocked_by / blocked-by / blockedBy | 仅说明未发现官方对应合同；不等于不存在其他依赖关系实现 |

特别纠正：本地 `collaboration_stage_review.go`、`collaboration_stage_execution.go`、`collaboration_runtime.go`、`collaboration_squad.go` 中存在已退役的 collaboration 自动执行路径，部分返回 Gone/410 或空列表。不能因为文件仍在就认为自动推进在役。普通 issue 的 Squad leader/stage barrier 与这些退役路径应分别看待。`iteration_lifecycle_apply.go` 的 preview hash/权限/版本校验也不等于成员间自动交接循环。

## 最值得学习的实现细节与验收场景

### 执行恢复：让“服务器认为已派发”与“执行器实际持有”对得上

[#12061](https://github.com/multica-ai/multica/pull/12061) 处理领取已提交、响应却丢失的情况。执行器报告自己持有的任务；服务器重发尚未被持有、也尚未启动的任务；首次派发时间限制总重投窗口；过期领取处理器不能为新一代任务创建 token 或终止它。移植时先固定“提交后断网”“旧响应晚到”“新老服务端混用”“重投仍失败”的测试，再调整本地协议。

### 团队交接：把普通往返交给成员，把异常交给负责人

[#11353](https://github.com/multica-ai/multica/pull/11353) 默认保持 leader 模式，可切 direct；成员获知角色、名单、团队规则与交接办法。成员间可以直接点名交接；达到同一对成员三轮往返或单 issue 24 小时二十次成员交接、发生失败、没有明确下一负责人时，返回 leader。向人交接不继续唤醒 Agent。活动记录需幂等、显示下一负责人和原因。数值是官方策略，可借鉴边界设计，不必机械照搬阈值。

### 实时刷新：本人的编辑立即可见，远程变化按批刷新

[#12049](https://github.com/multica-ai/multica/pull/12049) 将表格/侧栏的计数、成员集合和排序刷新合并到约一秒窗口；已加载行仍及时 patch；隐藏页积累脏标记、显示后一次补齐；本地写入主动 flush；同时处理旧请求、慢请求和无限列表下一页。验收重点是多 Agent 批量更新时请求量下降、隐藏页不刷、恢复后不漏数据，而非仅验证存在 debounce 函数。

### 协作文档：版本和冲突是产品的一部分

[官方 Workspace Docs 文档](https://github.com/multica-ai/multica/blob/v0.14.1/apps/docs/content/docs/workspace-docs.mdx) 包括目录、正文搜索、段落评论、@Agent、历史与恢复；实时共编需要可选 collab 服务。无服务时也有自动保存、冲突时保留本人草稿的降级体验。文档按工作空间共享，链接到私有项目不会自动变成私有；接入本地产品时应先定义权限边界。Agent 修改应保留版本和来源，不能只做多人同时输入。

## 适合暂缓或单独立项的内容

- 主题商城、动效和多语言扩展：已有明确用户需求再排，不能替代执行可靠性。
- Apps hub、外部 MCP OAuth、更多 IM/harness：按实际连接需求引入，避免无需求扩充维护面。
- Cloud 计费、席位和配额：与自托管/内部使用目标不一定一致，不建议作为功能追赶指标。
- warm pool：值得测量，但需要单独确认取消、超时、旧事件、会话身份及资源回收。
- 数据库异步提交与读副本：先衡量数据耐久性、读后写一致性和基础设施条件，不能整组照搬。

代码移植还应核对[当前官方许可](https://github.com/multica-ai/multica/blob/v0.14.1/LICENSE)：其文本包含 Apache 2.0 之外的附加条件，企业目录另有条款。本报告不对具体分发/商业方案作法律判断。

## 调研范围与交付边界

- 阅读官方最近 30 个 Releases 元数据，以 2026-11-03 至 12-04 的 12 个发布为主线。
- 交叉核对关键 PR 描述、v0.14.1 的官方文档和 12-06 的 main 提交。
- 本地只做源码检索、局部阅读和现有移植记录核对，未做全量提交差异或运行验证。
- 本轮仅新增本调研文档，未实现候选项、未创建 Trellis 任务、未提交或发布。
