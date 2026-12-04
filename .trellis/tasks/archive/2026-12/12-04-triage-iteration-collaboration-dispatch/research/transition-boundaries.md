# 原位转协作：事务、执行与迭代边界调查

> 2026-12-04 最终复核说明：本文保留源码调查和当时建议。D1/D2、首期终态执行历史支持、请求唯一范围、kind 与 wire 字段，以任务当前 `prd.md`、`design.md`、`api-contract.md` 和 `api-wire-contract.md` 为准；旧建议不构成未决需求或实施指令。

日期：2026-12-04。范围：当前工作树只读调查；仅写本研究文档，未实施、未运行测试。
本文中的“建议”不是已实现能力；准入条件须进入后续设计和验收合同。

## 结论

现有协作创建始终新建 issue，再同事务初始化协作身份、参与者、会话、事件与通知。
原位转换不是换一个负责人，也不能直接调用现有 CreateInTx，否则会产生第二个任务。
真正新增的边界是：同一个 issue 从普通写权限切换到协作写权限；全部并发旧写入必须重新分类。
迭代原有归属可以原样保留，但负责人变更仍需记录事实；“不增加范围”不等于“不记录审计”。
最需要产品决定的是协作发起人/验收人：当前直接复用 issue.creator_id，不能悄悄覆盖历史创建者。

## 已确认的十组关键证据

1. **创建身份与事务**：`server/internal/service/collaboration.go:195` 的 CreateInTx 不提交、不普通广播、不入队。
   同文件 `:320` 新建普通 issue，设置 `creator=actor`、`assignee=handler`，随后建立协作记录、参与者和会话。
   `:238` 起先恢复原请求，再检查创建开关/来源成员/接收人；业务拒绝可持久化，但提交不确定必须查询原键。
2. **发起人就是原任务创建者**：`server/internal/service/collaboration.go:120` 从 issue 的 creator_type/id 计算 Creator。
   `server/internal/collaboration/access.go:93` 起要求参与者身份；creator 可验收/取消/重开，handler 可提交验收。
   `:101` 明确来源结构编辑还要求 SourceMember，普通来源成员不自动获得协作管理权。
3. **分拣写入准入**：`server/internal/handler/triage.go:177` 拒绝机器代替人类审核；`:207` 持有设置/当前成员/状态目录/迭代栅栏。
   `server/internal/handler/triage_actions.go:421` 锁 issue、比对版本、要求 pending；待审项已有迭代指针则拒绝。
4. **接纳与迭代同事务**：`server/internal/handler/triage_actions.go:241` 用最终 accepted 投影准备一次 membership，再采一次时间。
   `:269` 接纳写入后提交该 membership；`:537` 写动作历史、通知，`:549` 提交；只有 accept_and_execute 后续尝试普通执行。
   `:212` 的普通 assignee 引用校验要求 member 属于来源空间，不能直接把外部协作人塞进这条旧分支。
5. **执行栅栏的原假设**：`server/migrations/650_collaboration_legacy_execution_fence.up.sql:1` 明说此前不支持普通转换。
   `:41` 对 issue 取 KEY SHARE，`:45` 拒绝协作 issue、捕获内容来源及协作评论；未来转换必须与这些锁竞争。
   `server/pkg/db/queries/issue.sql:92` 提供 issue FOR UPDATE；该锁与 KEY SHARE 冲突，普通非键更新锁不够。
6. **非终态执行不止 running**：`server/pkg/db/queries/agent.sql:1925` 的 active 查询仅含 queued/dispatched/running/waiting_local_directory。
   同文件 `:1939` 还存在媒体等待 deferred；`:2383` 起普通 deferred 自动重试会在未来重新入队。
   因此仅调用 HasActiveTaskForIssue 会漏掉仍可能恢复的执行意图。
7. **旧写入不能只靠入口判断**：`server/internal/handler/issue.go:4203` 在普通更新事务之前分类协作动作。
   `:3946` 的普通更新事务随后加栅栏、锁当前 issue；`:4007` 检查 admission，但现有流程不以转换为既有前提。
   `server/internal/handler/collaboration_boundary.go:87` 同样是普通端点的分类拒绝器，不能代替锁后的身份复核。
8. **个人办理关联具有私密性**：`server/pkg/db/queries/collaboration_work_issue.sql:1` 按 actor 查询关联；反向查询也含 actor。
   `server/internal/service/collaboration_work_issue.go:152` 对其他有普通任务访问权但无本人关联者返回 null。
   同文件 `:311` 创建 Agent 普通任务并独立执行，不能再把这个目标 issue 转成新的共享协作根而破坏既有桥接。
9. **保留迭代与记录负责人变化**：`server/internal/iteration/record.go:135` 保持任务身份、当前归属、结转与原始承诺。
   `server/internal/service/collaboration_workflow.go:244` 的 handoff 已演示 PrepareIssueRecord → 改 handler → RecordIssueChange。
   `server/internal/service/collaboration_iteration.go:78` 的 Prepare/CommitMembershipChange 仅用于真正改变归属。
10. **普通历史执行不是协作 run**：`server/pkg/db/queries/collaboration_records.sql:1` 明确不得联结普通 engine task/message/live resource。
    `server/internal/service/iteration_lifecycle_preview.go:245` 拒绝显式协作批量 move，整期关闭/结转仍走原合同。
    普通历史日志、token、快照不能因为 issue 增加协作标记就成为外部参与者的资料或权限。

## 建议的最小安全准入矩阵

下表是首期保守方案；不能用前端隐藏按钮替代提交时的事务检查。

| 状态/关系 | 首期建议 | 必要边界 |
| --- | --- | --- |
| pending 分拣项，人类审核人有当前来源成员权限 | 可进入“接纳并派发” | 一次原子提交；先满足分拣准入、接收人资格、资料共享与发起人规则 |
| rejected / duplicate / 损坏的待审迭代归属 | 拒绝 | 先走显式重开/修复，不借转换越过接纳 |
| accepted / not_required，非终态，未有关联执行 | 可转换 | 比对 issue 版本；保留身份、项目、父子关系、当前迭代；明确接收人 |
| done / cancelled | 首期拒绝 | 不借转换复活已结束任务或捏造正式协作验收 |
| 已经是协作任务 | 不再次转换 | 原请求重放返回原结果；新意图导向现有转交流程 |
| 普通负责人是人类或未分配 | 可转换 | 原负责人不自动保留 handler/验收权；额外参与者须有明确共享规则 |
| 负责人为 Agent / 小队，但没有任务记录或待恢复意图 | 可转换 | 原指派被明确替换为人类 handler；转换本身不入队、不恢复共享 AI |
| 任一 Agent/小队任务为 queued/dispatched/running/waiting_local_directory/deferred | 拒绝 | 检查整个 issue 的所有 Agent，不能只检查当前负责人；不得静默取消后强转 |
| 以原 issue 内容快照为来源的普通 quick-create 执行仍在途 | 首期拒绝 | 目标 issue_id 可能为空；需识别捕获来源，不能仅看直接 issue_id |
| 只有 completed/failed/cancelled 等历史执行记录 | 条件性支持，缺证明时拒绝 | 原日志保持普通来源授权；重试不得启动；不移植为协作 run；补全读取/下载/回调验收后再开放 |
| 已是任意人的 personal-work 目标 issue | 首期拒绝 | 全 actor 内部检查；向无权查看关联者只返回一般不可转换原因，不泄露原协作或关联所有人 |
| 来源成员、账号、接收资格或版本在等待期间失效 | 拒绝 | 当前锁内复核；不只相信预览、初始 GET 或前端 capability |

历史 run 的“条件性支持”需要独立验收，不能因为执行已经终态就认定全部旧写入安全。
已有普通父子关系不等于 active run；不要一刀切删除子任务，也不能把子任务执行自动纳入新协作权限。
普通转协作应保留合法非终态 status；in_review 不能凭原状态生成协作 delivery/acceptance 证据。

## 发起人、原创建者与负责人映射

- 原普通 creator 相当于历史提交人；分拣也可能由 Agent/渠道创建，并不保证是可验收的人类账号。
- 当前协作没有独立的“业务验收人”字段，Creator 权限由 issue.creator_type/id 决定。
- 最窄、无需改变角色模型的准入是“当前转换人就是仍有效的人类原创建者”，但这会排除代审和机器投递，覆盖不全。
- 若仍允许任意有权审核者转换，必须明确选择：沿用有效人类原创建者作为协作发起人，还是转换人成为新的业务发起人。
- 前者需清楚告知原创建者获得的验收责任，并使其成为有效参与者；机器/失效创建者仍没有合法映射。
- 后者应保留原 issue 创建归因，独立表达协作发起人；这会影响能力、交付、通知与展示，不能悄悄覆盖 creator_id。
- 推荐由父任务把该差异作为 D2 的实际产品决策收敛，不能写进实现计划当成已获批准。
- 当前 handler 必须是明确选择的合格人类账号；允许外部账号不等于授予来源成员、目录或迭代管理权。
- 原普通负责人、订阅人、评论者不会自然变成协作参与者；是否邀请属于资料共享合同，不能从旧身份自动推导。

## 事务与并发验收要求

1. 转换准备与提交都输出明确准入结果，但只有提交事务持有当前权威；重试复用同一原请求键。
2. 复用账号/来源成员/状态目录/迭代栅栏规则，确定与分拣现有 owner 一致的加锁顺序；不得把两个 owner 嵌套。
3. 在 issue FOR UPDATE 后，以新的读取语句复查协作身份、版本、全部执行意图及 personal-work 关联；预锁快照不充分。
4. 同一事务完成接纳（若需要）、责任映射、协作身份/参与者/会话、共享资料、迭代事实、原请求结果和通知 outbox。
5. 协作创建逻辑中的初始化可以复用其合同；新建 issue 那一步不能复用到原位转换。失败仅可留下可恢复的拒绝回执。
6. 分拣路径保留接纳的一次 membership join；外部 handler 由协作接收人校验授权，不能绕过或硬改普通 member 验证。
7. 已在迭代的转换使用 PrepareIssueRecord/RecordIssueChange 记录负责人变化，不执行 leave/rejoin、不清指针、不加结转。
8. 新建协作迭代入口才使用现有创建 membership；三入口不得各自复制统计或发起普通 Agent 入队。
9. 旧普通更新、评论/附件、插件写、状态回调及 enqueue/claim/retry，在锁后或实际写入处重新确认身份，阻止先读普通后写协作。
10. 验收必须强制执行两种提交顺序：转换 vs 普通编辑、入队/claim/deferred、来源撤权、处理人失效、迭代结束、个人关联创建。
11. 双击、相同键不同载荷、两个人同时转换、提交回包丢失，分别验证原回执和一次派发；不以当前 live 状态猜原结果。
12. 资料共享范围尚未确定；历史 run 不应随“共享评论/附件”默认变成协作执行记录或运行授权。

## 后端可拆工作包

| 工作包 | 交付与依赖 | 主要验收 |
| --- | --- | --- |
| B1 准入与角色合同 | 先完成 D1/D2；统一三入口的版本、接收人、资料选择、执行/关联拒绝码与原请求查询 | 角色/状态矩阵、不可见关系不泄露 |
| B2 原位转换事务 | 在 B1 后保留原 issue，初始化协作身份与一次责任变更；与新建路径共享合同而非复制创建实体 | 一次提交、失败不半成、原 ID/编号/归属不变 |
| B3 分拣组合动作 | 复用原分拣接纳与动作历史，和 B2 在同一 owner 下完成；外部接收人走协作授权 | pending→accepted+协作同时成功或全回滚；零普通执行 |
| B4 执行与旧写入屏障 | 与 B2 联调前完成写入清单；active/deferred/捕获来源、personal-work、普通端点锁后分类 | 双向真实并发、无旧执行扩权、无新共享运行 |
| B5 迭代/历史/通知证明 | 复用事实 recorder 与原 outbox，覆盖外部 handler、整期关闭与原请求恢复 | 计数与原始承诺不变、一次通知、历史资料保持授权 |

B1 是共同前置；B2/B4 可在明确合同后分工，B3 必须等转换 owner 可组合；B5 从合同阶段就维护交叉验收用例。
历史执行开放可作为 B4/B5 的后续小增量，不能删历史或迁移日志来让首期检查“通过”。
