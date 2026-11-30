# 后端、运行时与数据边界核对

核对日期：2026-11-30。本轮仅阅读源码并写规划资料，未改产品代码、数据库或运行环境，未运行测试。以下行号指本次核对时工作区。

## 结论

共享 AI 是独立的授权、批次、运行、终止证明体系，不是一个 UI 模式字段。删除必须同时覆盖创建/评论中的输入、资源授权、后台晋升、claim/permit、恢复与派生唤醒。普通任务还有独立的 SQL 执行隔离，必须保留。

人的流程当前复用了 AI queue 的事务和权限：不能把 `control_ai` 一律置 false 后直接删类，也不能删除 `collaboration_session` 表。需要把人工权限与生命周期从执行队列中拆出，同时保留人工操作幂等、撤权、并发版本、事件及历史。

验收后的项目知识提取实际由服务器 LLM worker 执行，不使用共享资源 grant 或 collaboration run。按主任务已明确的边界保留它及普通任务知识消费；旧 `manual` 对该自动提取的排除必须保留为只读历史语义。

## 1. 入口和写入路径

| 路径 | 当前实现和锚点 | 规划处理 |
| --- | --- | --- |
| 创建协作 | `server/internal/service/collaboration.go:156`、`:190`、`:303`：人身份、源成员、处理人、creation gate、初始字段、issue/participant/session/event/notification/operation 同事务；`:203` 接受 `manual/assisted`，`:327` 写 manual | 保留人的原子创建和初始字段。删除运行模式请求/响应/操作；旧客户端提交模式字段时不得产生任何执行权限。保留历史 manual 排除语义，见知识部分。 |
| 详情投影 | `server/internal/handler/collaboration.go:181` 读取 session/control version；`:192` 人工 delivery；`:201` 调用 `ExecutionView`，`:206` 用执行版本重新开放 ControlAI | 删除 ExecutionView、resources、AI action 投影依赖；详情、人工交付不能因执行 schema/daemon 版本不可用而失败。 |
| 评论即命令 | `server/internal/service/collaboration_comments_create.go:17` 在一个人工评论事务里解析 AI mentions、target versions、test subject、锁资源；`:106` 调用 `AppendCollaborationInputInTx` | 保留评论、附件、线程、人的 mention；去除 AI target/测试执行参数与命令生成。含旧 AI mention 的文本可作为普通文字保存；带显式执行字段的旧请求应明确拒绝，不能宣称执行成功。 |
| 队列写入 | `collaboration_queue.go:123` SubmitCommand；`collaboration_batches.go:61` AppendCollaborationInputInTx、`:156` appendInput、`:280` 插入 command | 删除生产入口；过渡期间服务级永久拒绝，防止内部调用绕过已删除的路由。 |
| 资源入口 | `collaboration_targets.go`、`collaboration_resources*.go`、`collaboration_resource_offers*.go`、`collaboration_authority.go`、`collaboration_switch*.go` | 删除登记、提供、采纳、consent、切换、恢复等生产能力。保留必要的历史查询及退役收敛代码，不保留可重新开启入口。 |
| 管理员开执行 | `server/internal/service/admin_collaboration_gate.go:25` 常量、`:56` 允许 open_execution、`:202` 写 gate | 必须删除/拒绝 `open_execution`，否则 DB gate 被重新打开后旧路径可能复活。人的 creation gate 是另一维度；不要为了停执行把协作创建关掉。 |

路由集中在 `server/cmd/server/router.go`：

- `:1682–1719` 创建、材料、参与人、转交、补充信息、结果交付与验收大体保留。
- `:1720` ai-policy，`:1740` targets，`:1741–1764` 共享资源、consent、switch、grants、control、commands，以及 `:1768–1769` AI target/trigger preview 需要删除执行功能。人的 mention 若继续复用路由，响应必须只有人。
- `:1765–1777` 评论与讨论、`:1784–1790` 人工共享材料/版本历史、`:1802–1803` 编辑/lifecycle 保留，先拆权限与队列依赖。
- `:1416–1451` runtime 路由需分类；claim、permit、capability registration、runtime business reads/writes 一律退休；终止相关窄接口按第 5 节临时保留。
- `:1700–1704` run records/test reports/handoff/command history 可作为有权限的历史读取保留，不因此允许新写入或重跑。
- `:1791–1800` knowledge candidates/jobs 不能按名称机械删除，见第 7 节。

旧客户端 API 的具体错误码建议统一为 `collaboration_ai_removed`，已认证且有对象权限的执行写请求返回 410；不存在或无权对象继续遵循当前 404/403 防泄露行为。删除后不提供改名后的等价执行接口。复用的人工端点应识别并拒绝显式执行意图，保留纯人工字段。旧操作回执只能恢复事实，不能触发副作用、再授权或新调度。

## 2. 人工流程不能继续依赖 AI 控制

关键耦合：

1. `server/internal/collaboration/access.go:95` 的 `CapabilitiesFor`：有效人账户 + 源成员/参与者控制可读；真正的管理动作要求参与者。`ControlAI` 被赋给所有当前参与者；open 同时依赖状态类别及 queue_state。
2. `server/internal/service/collaboration_workflow.go:25` 人工请求继承 `CollaborationQueueRequest`；`:85` 人工事务嵌入 `collaborationQueueTx`；`:481` 创建该事务；`:567–578` 人工写锁 session、channels、targets。
3. `workflowRoleAllowed(:395)` 的 leave、complete/cancel/reopen/return_acceptance、information、stage 都用 `ControlAI` 代表「当前参与者」。其中生命周期操作以创始人身份做 replay 授权；信息交付操作把当前 handler 检查放在首次 action 内，使转交后同一 key 仍可恢复原操作。
4. `collaboration_lifecycle.go:567` 完成/取消关闭 session、取消命令并 stopTargets；重开逐一 pause target。`:637` 的状态、iteration 写入和 `:657` 的交付事件才是应保留的业务事实。
5. `collaboration_workflow.go:297` 离开/移除参与者还会锁 grant、取消作者 waiting commands、停止失效 work。
6. `collaboration_delivery.go:373` 人工交付能力要求 ControlAI，`:384` 用 ChangeAIPolicy 推断 creator-handler；`collaboration_lifecycle.go:133` 也借用该字段判断本人交付。
7. `collaboration_memory.go:295–300` 人工共享材料编辑/创建人 purge 依赖 ControlAI；`collaboration_memory_operation.go:129` 操作事务同样检查 ControlAI。
8. `collaboration_comments.go:240` 人工评论事务锁 targets；`:comments_create.go` 的资源读取/版本检查会使纯评论被退休运行状态牵连。

建议最小拆法：

- 从既有 access 状态使用「有效 Human principal、当前未撤销 participant、Creator/Handler」判断人工权限，不借 `ControlAI`、`SubmitCommand` 或 `ChangeAIPolicy`。不要用 `Read/Comment` 替代参与者检查，因为源空间成员可能只拥有阅读/评论权。
- 保留现有账户 fence、participant epoch、collaboration revision、lifecycle epoch、request id/payload hash、operation replay 和锁顺序。人工 workflow transaction 直接拥有这些字段及所需 issue/session 锁，去掉 channels/targets/grants 的常规锁与执行控制回执。
- `collaboration_session` 当前还承担 event_seq、生命周期关闭状态和大量查询 join。首批保留其记录及人工事件字段，停止把 queue_state 当作可恢复执行的状态；人工「开放/关闭」统一由 issue status/lifecycle 得出。若暂留 queue_state 为数据库历史镜像，必须保证它不能阻止人工动作或被重开操作恢复为执行授权。
- 人工 memory 保持原权限范围：当前参与者在非终态可以更新/恢复；仅当前创建人按既有规则 purge；已关闭任务只读，保留版本 CAS、原因、历史、knowledge invalidation。不是把全体源空间成员升级为可写。
- 完成/取消/转交/离开不再运行 AI 停止流程；退役停止由部署迁移的一次性处理拥有。退役未确认的外部进程不能阻塞人的后续评论、交付和验收。
- 回放已成功的旧人工操作仍恢复原事实，不要求已经不存在的执行版本/target。旧工作流回执中 execution 字段只能被忽略或历史读取，不能再执行它。

## 3. 普通任务执行边界必须保留

`server/internal/service/issue_admission.go:11` 的 `checkIssueExecution` 依次检查 triage admission、普通执行内容来源、stage child 与触发评论；`:42` 的 `checkOrdinaryExecutionSource` 对 `IsCollaborationIssue` 返回 `unsupported_collaboration_action`。`admission.Check` 本身只负责 triage，它不是阻止协作 AI 的充分条件。

调用点包括 `task.go:1235/1399/1484` enqueue、`:4247/4345` 后续任务操作、`:6419` 触发路径；真正开始边界 `task_start.go:82` 在锁 task/issue 后再次调用。

更底层的数据库边界位于 `server/migrations/650_collaboration_legacy_execution_fence.up.sql:5`：`lock_issue_execution` 拒绝 issue、captured source context、trigger/coalesced comment 所属协作内容。`server/pkg/db/queries/agent.sql` 的普通 insert、claim、start、retry/coalesce 等多个 SQL 调用此函数（例如 `:389/:442/:655/:842/:927/:2819`）。**不能随着共享执行删除这个函数或 issue_collaboration 身份表。** 旧 agent_task_queue 历史行亦不能因此重新可运行。

保留的语义：

- 一个普通任务只因 `parent_issue_id` 指向协作任务，仍是普通任务；该 parent link 不授予读取协作正文、材料和评论的权力。
- 创建/重试/claim/启动及 trigger/coalesced/source-context 进入协作内容时继续拒绝，不允许换一个普通任务的 shell 套用协作私有上下文。
- 普通 workspace agent/squad、普通任务、chat、ordinary task knowledge、一般 managed runtime/installations 保留。
- `plugin_event_dispatch.go:237/:263` 对 collaboration source 的内容隔离保留；协作私有内容不能因删除专用执行而流入普通插件事件派发。
- 既有 `handler/collaboration_boundary_test.go` 的普通更新/删除/混合 batch/rerun/机器读取拒绝应继续通过。

父子唤醒需区分两类：

- 共享小队成员完成后的 leader/continuation 唤醒退休：`collaboration_runtime_capabilities.go:730` 的 `completeProvenRuntimeRun` 在未 seal expansion 时会 `ScheduleCollaborationSquadWakeup(:756)`；runtime scan/promotion 和 squad join 都必须不可创建后续 run。
- 普通父任务唤醒保留：人工 close 产生 `collaboration_lifecycle.go:631` 的仅本次提交 `ParentWakeup`，`handler/collaboration_lifecycle.go:82` 在成功后调用 `notifyParentOfChildDone`；`issue_child_done.go:272` 重读并拒绝协作 parent，允许普通 parent，仅传协作 child 的安全引用信息。回执 replay 不携带该 post-commit 副作用，保持一次性。

## 4. 运行时 admission 与派生链

现有链：

`human input → command/batch → ListRuntimeRuns → promoteCollaborationRuntimeBatch → ClaimRuntimeRun → PermitRuntimeRun → process → outcome + proof → group settlement / squad wake`。

定位：

- `collaboration_runtime.go:626` ListRuntimeRuns；`:550/:558/:566` wake/waiting/candidate 扫描；`:684` 晋升批次。
- `collaboration_runtime.go:336/:343` currentAdmission/currentGroupAdmission 目前检查 ai_policy、deployment gate、status/admission、session/channel/target、group/batch、grant/config/owner/binding epochs、每个 input author。
- `collaboration_runtime_capabilities.go:125` claim；`:334` permit；`:428` outcome。
- `collaboration_squad*.go`、`collaboration_group_dependencies.go`、`collaboration_batches.go` 为共同输入与派生工作路径。仅停止 root dispatch 不足以阻止老 run 派生新成员或继续 leader turn。
- `server/internal/daemon/daemon.go:4781` 初始化协作 poller，`:4855` 恢复 proof，`:4897` 在普通机器任务之前尝试协作 dispatch；`daemon/collaboration.go:262` dispatch。

实现必须同时做到路由删除/拒绝、服务 admission 永久退休、DB gate 防御关闭、无批次晋升和派生 wake。不能把「永久关闭」实现成用户/管理员还能切换的配置；既有 creation gate 不受影响。

## 5. 最小非破坏退役

不要 DROP 历史表、删除用户资源、批量删除普通任务，或凭停止请求伪造进程已经退出。建议部署步骤作为现有升级说明的一部分，使用任务专属、可重跑的一次性脚本/命令和现有停止证明逻辑；不新增管理产品、仪表板或永久调度系统。

1. **先切断生产。** 停旧 API/worker 写入，部署永久执行拒绝；旧机器客户端不再得到新 claim/permit。关闭 execution/host gate 并推进 epoch 作为防御，但保留 creation_enabled。移除管理员 reopen execution 动作。多副本部署必须完成旧代码停服后再退役数据，避免旧服务在迁移之后重新打开门或写入命令。
2. **记录并终止队列。** 按 issue/session 的既有锁顺序撤销现存有效 grant、停止 target/channel、取消 waiting 命令与尚未消费的批次、seal group expansion、取消 delegation。保留原命令正文、作者、时间、批次关系和停止原因，新增退役原因如 `collaboration_ai_removed`。重跑不重写已完成结果或重复事件。
3. **区分从未获准和可能已启动。** `collaboration_control.go:684` stopRun 已区分 never-launched，`:724` 要求 authorized_attempt_seq=0、未 started 等肯定事实。可证明从未获准的 run 通过既有结算路径结束；拿过 permit、响应丢失或有 host launch 的 run 只能标 stop requested，不能标 success 或释放占用。
4. **保留窄终止回收。** `collaboration_runtime_capabilities.go:590` stop-intent、`:614` AcceptRuntimeProof、`collaboration_host_runtime.go` host launch termination，继续只接受原 run 的 retained termination capability。它们不要求当前有效 grant，因此 grant 撤销后仍能安全回收。不要同时撤销 termination token。保留必要的 recording seal 元数据接口以收敛既有 daemon 的本地记录，不能开放新的正文、附件、memory 或 test-report 写入。
5. **封死回收再入队。** `collaboration_groups.go:249` settleProvenGroup 和 `:312` returnNeverLaunchedInputs 当前会把已证明未启动的 input 放回 waiting（`:355`），而 `completeProvenRuntimeRun` 可能 schedule squad wake。退役路径必须把这些 input 最终取消、不新建待执行 batch、不创建派生 run；不能通过伪造整个人工任务 closed 达成，因为会破坏人工生命周期。
6. **按证明释放资源。** `completeProvenRuntimeRun(:730)` 撤 business capability、释放 `collaboration_runtime_reservation`、结算 delegation/group；每个后代各有证明，父 proof 不能代表后代。`agent.sql:852/:1916` 普通容量仍计入未释放的协作 reservation；只有真实终止证明后释放，避免普通 AI 和遗留进程抢同一槽位。
7. **daemon 升级保持只回收。** `daemon/collaboration.go:93` 读取本地 ledger 并为 unconfirmed 保留槽；`:185` recoverProofs 使用 narrow proof client；`collaborationrun/runner.go:58` 旧记录恢复会收敛而非 relaunch。新 daemon 删除正常 dispatch/注册/执行生产，但保留已存 ledger 的终止/证明回传和 host cleanup。不要简单把 config 设 nil：当前初始化会直接跳过 ledger，丢失未知进程占用。不要删 ledger、nonce tombstones 或安装目录来宣称完成。
8. **退役完成判据。** 新增协作 run/attempt/grant 数为零；waiting 命令无剩余；无可扩展 group/派生 wake；所有仍占用的 reservation 可解释为尚无退出证明。对离线 daemon/无法证明的记录在现有升级报告中列出有限清单，保持终止回收与容量保护，不能误报全部退出。用户业务人工流仍可继续。

停止 gate 并不撤回此前已经返回的 permit；进程可能在网络中断下仍运行。因此「立即阻止后续 API 授权」与「已授权进程退出得到证明」是两个验收项。

## 6. 数据保留及 stage 验收阻塞

表应按用途处理，而不是统一删 `collaboration_*`：

| 用途 | 主要表 | 处理 |
| --- | --- | --- |
| 人与任务 | issue、issue_collaboration、issue_participant、issue_handoff、collaboration_session、collaboration_operation、collaboration_event、collaboration_notification、collaboration_account_fence | 保留；移除 session 执行用途，不删除身份/版本/事件。 |
| 人工材料和讨论 | comment 及修订/反应、collaboration_attachment、collaboration_attachment_reference、collaboration_memory_version | 保留原 ID、内容、ACL、下载和版本历史。历史 AI 作者也保留真实来源，不改写成人工提交。 |
| 已退役执行事实 | collaboration_target、resource_offer、grant、channel、batch、command、execution_group、group_input/dependency、delegation、run、run_event、attempt、business_capability、termination、runtime_reservation、switch_proposal/consent | 首批保留历史及停止证据，停止新增生产；只允许有限终止收敛字段写入。 |
| stage 历史 | collaboration_stage_task/role/candidate/decision/child/revocation/submission、test_subject、stage_execution_intent/observation、stage_rollback_observation | 保留事实和读取；不得继续用退休共享运行产物作为人工交付必需项。 |
| 知识 | project_knowledge_policy、collaboration_knowledge_candidate/target/invalidation/job/batch/attempt/evaluation/validity，普通 task knowledge | 保留，按第 7 节调整人工生命周期依赖。 |

关键 schema 出处：`571_collaboration_schema.up.sql`，`620_collaboration_targets.up.sql`，`681_collaboration_channels_batches.up.sql`，`739_collaboration_memory_version.up.sql`，`805_collaboration_stage.up.sql`，`829_collaboration_stage_execution.up.sql`，`844_project_knowledge_automation.up.sql`，`861_collaboration_stage_submission.up.sql`。

**stage 是实施前必须落实的技术门槛。** 当前只要项目 stage policy enabled，人工提交和验收也受完整机器证据链限制：

- `collaboration_stage_qa.go:29` QA report 从 collaboration run event 解码，关联 retained run，检查可用性；`:175` QA approve 必须有 TestReportID。
- `collaboration_stage_completion.go:96` enabled 项目开启 stage gate；`:145` stageCompletionFacts 需要角色/范围/verification/code candidate/CI/release approval；`:231` 之后还要求成功的 StageExecutionIntent terminal observation，并重查普通 child artifact。
- `StageExecutionIntent` 本身是受信任的服务器部署/回滚集成，并非共享 agent run（`collaboration_stage_execution.go:58` 调用 StageExecutionSources.AuthorizeExecution）。不能把所有 stage 实现笼统称为 AI；实际不可继续满足的是整条链含强制共享运行测试报告，并把它强制用于人工交付。
- `prepareStageMutation`、`FinishStageMutationInTx` 会在提交、完成的事务内前后检查；`collaboration_completion_preview.go:193/:244` 也调用同一事实；只删 UI stage 会留下无法完成的人任务。

本任务建议明确退休协作专属的机器阶段执行/测试流程及其对人工 submit/complete 的强制绑定。人工交付继续使用已有结果、依据、文件、发起人确认；已有普通项目交付 policy、M1 artifact/CI/权限真实性、普通 issue 完成约束保留。不要给旧 stage 伪造一个「人工通过」的运行报告，也不要全局关闭项目 policy 来放行。

同一修改必须覆盖人工 submit/self-complete、acceptance complete、admin lifecycle、preview、prepare、final writer check、reopen，确保不再因不存在的新 runtime report 死锁，也不打开机器代验收。保留 stage 历史读取；若既有 source 选择/投影还需要这些记录，不能先删除表或查询。

普通 child 的 admission 另行保持：`collaboration_stage_admission.go:29` 查询最近协作祖先；`:71` 区分人/机器创建；`:130` 既有 materialized mapping 与 machine origin；`:168/:190` enqueue/start fences。它们不是共享 runtime 的开关。不要因移除 UI 而给历史映射 child 自动解除原有机器执行约束；也不要因为普通 child 有协作 parent 就禁止所有普通执行。实施时必须将这组旧规则与人工 root 新完成规则分别验证。

## 7. 独立知识自动化保留，历史 manual 不静默扩权

证据：

- `main.go:706` 单独启动 `KnowledgeAutomationWorker(..., h.LLM)`；`collaboration_knowledge_automation_worker.go:58` claim 数据库 knowledge job、`:102` 处理，模型请求在 `collaboration_knowledge_automation_model.go:300`。没有共享 grant/target/run 派发。
- `collaboration_lifecycle.go:678` 仅 completed 后调用 `enqueueAcceptedKnowledgeAutomation`；`collaboration_knowledge_automation_jobs.go:122` 要求 accepted decision、project、closed，并校验正式交付证据；SQL 注释明确它只插入轻量 intent，不在原业务队列执行。
- `collaboration_knowledge_policy.go:54` 默认项目 policy 开启，候选上限 3；由项目规则拥有，不是协作共享资源配置。
- 历史 manual 的排除存在三道：`jobs.go:127` 新 intent；`jobs.go:365` explicit retry；`snapshot.go:221` 执行前/结算快照。删除 ai_policy 判断会让旧 manual 任务在 reopen/accept 或 retry 后开始 LLM 提取。
- `snapshot.go:218` 和 `collaboration_knowledge_validity.go:142` 用 lifecycle + session closed 验证来源；人工 session 解耦时要改为新的统一人工关闭判断，保持 accepted event/submission/epoch 的绑定。
- `task_knowledge.go`、`task_knowledge_prepare.go`、daemon knowledge 和协议中大量名称含 CollaborationKnowledge，但为普通 workspace AI 提供知识消费、授权、撤销验证；不能随共享运行删除。

建议保留原 ai_policy 数据为只读的历史排除事实（不再作为产品模式、执行权限或可改请求）。新建任务没有模式选择；独立知识自动化按当前项目 policy 运作。旧 manual 行保持排除，不能在迁移统一改 assisted，也不能以首次新代码读取、retry、重开或重新验收为由重置。新/旧 `assisted` 标签均不意味着允许共享执行。

不为历史已完成任务补造 knowledge jobs、不批量重试失败 jobs。原已授权独立 knowledge job 仍按项目 policy、来源权限、验收 epoch、已冻结配置执行；旧 manual job 被既有排除拒绝。保留已发布知识的来源追踪、撤回和权限失效处理。Account/config reconciler 中用于历史证明/访问撤销/知识 invalidation 的部分需要保留；只删除资源再授权/调度生产部分。

## 8. 实施顺序和回归落点

推荐顺序：先定义人工权限/生命周期和 API 拒绝契约 → 建立普通执行不绕过与人工交付回归 → 删除执行生产和共享 UI/API → 拆人工 queue/ControlAI 耦合与 stage completion 门槛 → 非破坏迁移和只终止 daemon 收敛 → 验证知识/普通任务/历史行为。

现有覆盖可直接作为回归基础，但很多正向执行测试应改为退役拒绝测试，不要为了通过而保留生产路径：

| 验证目标 | 已有测试位置/代表用例 | 必须补充或改变 |
| --- | --- | --- |
| 人工原子创建与恢复 | `service/collaboration_test.go`：CreateIsAtomicIdempotentAndScoped、CreateRollbackAndConcurrentReplay、CreationUnknownCommitRecoversOriginalIdentity；`collaboration_source_fields_test.go` 初始字段事务 | 无模式/无 target/grant 也成功；老请求执行字段不产生命令；creation gate 不受 execution 退休影响。 |
| 生命周期并发/权限 | `collaboration_lifecycle_test.go`：AuthorityAndExplicitReopen、RequiredWritesRollbackAndLostCommitRecovers、ConcurrentCloseAndSubmission、ConcurrentSameRequestHasOneEffect | 删除执行设施、关闭 gate、旧 run 未退出均不阻断人工操作；人权限不因 ControlAI=false 消失；非参与源成员不获管理权。 |
| 人工材料 | `collaboration_memory_test.go`：AuthorityMatrix、ClosedIssueIsReadOnlyExceptPurge、ConcurrentWritersFromOneBaseCommitOnce | Human edit/restore/purge 保持原矩阵；runtime memory 永久拒绝；旧 AI 版本可读且作者不改写。 |
| 通用 API 绕过 | `handler/collaboration_boundary_test.go`：LegacyIssueWritesCannotBypassCollaborationLifecycle、LegacyMixedBatchRefusesBeforeAnyCollaborationSideEffects、LegacyCollaborationCommentAndRerunPathsStayInert；`migrations/legacy_execution_boundary_test.go` | 直接普通 enqueue/claim/start/retry/coalesce、quick-create source-context 与触发评论不能引入协作内容；并发和 SQL 层仍 fail closed。 |
| 旧客户端/机器权限 | `cmd/server/collaboration_execution_routes_test.go`、`collaboration_single_agent_routes_test.go`、`collaboration_squad_routes_test.go`、`collaboration_machine_completion_refusal_test.go`；`handler/collaboration_execution_version_test.go` | 所有旧 execution versions、human JWT/PAT、managed bearer、旧 business token 执行入口不可用；纯人工读写继续可用；老 response 字段不会导致客户端执行。 |
| 退出证明与占用 | `service/collaboration_runtime_test.go`：ManagedRuntimeBatchProofAndExactReplay、TerminationSurvivesOwnerAndRuntimeRemoval；`collaboration_control_test.go`：StopAliasIncludesEveryGroupDescendant；`task_collaboration_capacity_test.go` | 退役后 proof 可重放、旧 token 不可写业务、未知退出不释放容量；每个后代独立证明；seal/proof 不回 waiting、不唤醒。 |
| 本地恢复 | `server/internal/daemon/collaborationrun/*_test.go` 与 `daemon/collaboration*_test.go` | 重启/丢响应/离线/host 与 namespace 两类旧 ledger；只有终止收敛，无 claim/permit/relaunch；不删除证据。 |
| 父子边界 | `handler/collaboration_parent_wakeup_test.go`：ChildWakeupRunsOnlyAfterConfirmedCommit、ChildCompletionWakesOrdinaryParentOnce、ChildWakeupRechecksParentBeforePublishing；`collaboration_children_test.go` | 普通 parent 仍醒一次，shared parent 永不进入 ordinary AI，普通 child 独立合同仍在。 |
| stage 与验收 | `collaboration_stage_completion_test.go`、`collaboration_stage_completion_*test.go`、`cmd/server/collaboration_stage_completion_preview_integration_test.go`、`delivery_completion_collaboration_integration_test.go` | 新人工任务没有 runtime report 仍能提交/验收，旧 enabled project stage 不造成死锁；preview/write/admin 一致；普通项目 artifact 与交付 policy 反例仍拒绝。 |
| 知识独立性 | `collaboration_knowledge_automation_test.go`、`collaboration_knowledge_automation_worker_test.go`、`task_knowledge*_test.go` | 已验收的新人工交付按项目 policy 生成独立 job；旧 manual 在迁移/重开/重新验收/retry/worker 接管均不运行；history/validity 不失效；普通 AI 的知识能力未误删。 |
| 数据迁移 | `server/internal/migrations/`、`server/cmd/migrate/` 测试模式 | 升级前后人工行/附件引用/历史/ID 不变；重复退役幂等；旧运行各状态矩阵；有遗留数据时 rollback 不恢复共享执行（必要时拒绝向旧执行版本回滚）。 |

实施期命令（本次规划未执行）：

```bash
# 使用此 checkout 的隔离、已迁移 DATABASE_URL；不得把测试跑到共享/生产 DB。
make test

# 定位迭代检查，须在已加载同一隔离环境后运行：
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./internal/collaboration ./internal/service ./internal/handler ./cmd/server -run 'Collaboration|KnowledgeAutomation|StageCompletion|TaskKnowledge|Ordinary.*Collaboration' -count=1
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./internal/daemon ./internal/daemon/collaborationrun ./internal/migrations ./cmd/migrate -count=1
go -C server vet ./...
make sqlc
```

`make test`（Makefile:383）会确保目标 DB、迁移并执行带 race 的 Go 测试；`service/collaboration_test.go:32` 缺 DATABASE_URL 会 skip，因此仅看到 PASS 不等于数据库回归已执行。测试不得调用用户已安装真实 agent CLI；用现有 fake executable / fake HTTP model。修改 SQL 后运行 sqlc 并检查生成差异，新迁移遵守无外键、并发索引单独 migration 的项目约束。

## 9. 剩余风险及落地检查

- 最大风险是跨层名称误导：同样叫 collaboration 的 session、知识和 stage 部分实际承载人工历史或普通任务约束。删除前按本表逐一标注 reader/writer，不做目录级删除。
- schema 状态可能来自条件 migration；数据退役前核对实际表/列，不只看 schema_migrations ledger。迁移不能把缺失证明补成成功。
- task completion 旧测试部分明确要求 stage block，应随着产品规则改成新的行为验收，同时保留普通项目/机器代验收的反例，不能把它们全删。
- 历史 run 资料读取与未退出进程收敛所需代码，属于有限的历史/退役处理，不构成可选共享 AI 能力。最终可在所有支持的部署均无未确认运行后另行删除回收代码；本轮不承诺无证据地清空。
