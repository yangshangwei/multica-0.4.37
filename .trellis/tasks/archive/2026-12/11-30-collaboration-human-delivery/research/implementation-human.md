# 人工后端实施与验证记录

实施归属：`human_backend`。本记录只汇总人工权限、生命周期、阶段依赖、独立知识及关联路由检查；运行退役、迁移、前端、Web/Desktop 的全局证据由主会话汇总。

## 实施结果

- `server/internal/collaboration/access.go`：人的权限仅由已验证人类身份、启用账号、当前参与关系、发起人/处理人及业务状态决定。兼容响应的 AI control/command/policy 能力恒为 false。源空间成员身份不自动赋予受限人工操作。
- `collaboration_workflow.go` 从 queue transaction 拆开；保留原顺序锁、账号/参与 epoch、人工 event sequence、幂等与原请求恢复。移除转交/离开/移除成员与共享资源撤销/停止的事务耦合。
- `collaboration_lifecycle.go`、delivery/handoff/memory/information 和 admin 路径按人工事实推进。完成/重开不改写保留 queue/run/proof；管理员回执恢复接受合法历史 queue enum，不要求人工完成同时关闭 AI queue。
- 独立 knowledge automation 的完成/来源有效性使用 issue status category + 正式 accepted event、submission、lifecycle epoch。历史 `ai_policy=manual` 只作为不可修改的知识排除事实，creation/worker/retry/reaccept 继续保留；已有合法发布知识不会因之后的 policy off/manual 被删除。
- 删除协作专属 stage role/proposal/scope/code/review/advance producer 和 materialization bypass；旧写服务均返回 `collaboration_ai_removed`。删除 prepare/final/preview/admin/ordinary status writer 的强制 QA/runtime/deployment 门槛。
- 历史 stage/source/report/read authority保留；history view 不再提供 signable actions、live targets 或 stage capabilities。StageExecutionSources 不再有 Execute，rollback metric producer 返回410；仅旧 intent 的受信终止观察仍可保存事实。
- 普通项目 stage policy、普通 child admission/dispatch/claim 规则、M1 artifact真实打包和源权限/授权消费规则保持独立。真实普通任务 idle/reclaim 并发夹具已改成无 shared producer 的普通 managed namespace + 历史 artifact。
- 交叉审查发现协作根任务的转项目/清空项目仍调用旧 stage-exit gate，现删除该专属 gate/helper。普通 M1 reason/admin/source/status 限制及项目删除 gate 保留；已启用的项目 stage policy 不会因人工转项目被改写。
- 详情/创建 DTO 新增明确 `legacy_knowledge_excluded`，只由存储的 `ai_policy=manual` 派生。旧客户端所见 `ai_policy=manual` 为兼容投影，不再被新客户端误当成所有任务均排除独立知识整理；历史 assisted 和新任务均为 false，历史 manual 为 true。

## 主要文件

生产：`internal/collaboration/access.go`；`internal/service/collaboration{,_workflow,_lifecycle,_delivery,_handoff,_memory,_information_state,_information_repair}.go`；`collaboration_knowledge_automation_{jobs,snapshot}.go`；`collaboration_knowledge_validity.go`；`admin_collaboration{,_view}.go`；`collaboration_stage*.go`；`collaboration_completion_preview.go`；`delivery_completion.go`；`issue.go`、`issue_status_write.go`；对应 handler status/admin callsites。

回归：`collaboration_human_delivery_test.go`；workflow/lifecycle/handoff/info/memory/admin tests；普通 stage policy/child/source/preview/M1 fixtures；`collaboration_knowledge_{authority,final_matrix,resolve}_test.go`；`collaboration_knowledge_automation_worker_test.go`；`task_idle_claim_read_concurrency_test.go` 的 fixture；cmd/server human/M1/机器代验收 route tests。

删除的正向共享执行测试改为410拒绝或导入历史数据，仅用 fake provider / 本地 HTTP model / 真实临时 artifact packager，无用户真实 AI CLI、商业模型。

## 验证证据

全部 DB 命令经 `.context/collaboration-human-delivery/run.mjs` 在执行前核对 current_database/address/port。human、human_final、router 为主会话分配的任务隔离库。生产 packager 对安全目录的检查保留，测试 TMPDIR 使用 canonical0700目录。

| 日志 label | 结果 | 内容 |
| --- | --- | --- |
| `human-regression-06` | 303具名PASS，0FAIL，0SKIP | 人工创建/交付/补充信息/资料/回滚/知识 |
| `human-stage-06` | 258PASS，0FAIL，0SKIP | 历史源隐私、普通 child/project规则、M1 artifact/consumer/candidate/preview/admin |
| `human-race-02` | 196PASS，0FAIL，0SKIP；race无告警 | 人工事务/并发与M1/source读取 |
| `human-router-stage-02` | 118PASS，0FAIL，1SKIP | 真实HTTP stage退休、普通policy、M1与preview；旧交互stage harness跳过，后已删除 |
| `human-router-human-01` | 6PASS，0FAIL，0SKIP | source departure、transfer、人工完成及M1当前来源/恢复 |
| `human-router-completion-02` | 11PASS，0FAIL，0SKIP | 真实task凭据/agent hints不能代替人验收；同一原payload由人完成 |
| `human-ordinary-claim-01` | 7PASS，0FAIL，0SKIP；exit0 | 普通任务idle/reclaim与R4两种锁次序/当前权限，使用无shared producer夹具 |
| `human-knowledge-03` | 10PASS，0FAIL，0SKIP | 跨kind幂等、历史command receipt不能变knowledge receipt、普通task知识prepare/replay |
| `human-router-full-02` | 2265PASS，0FAIL，4SKIP；exit0 | 完整cmd/server。见跳过说明 |
| `human-final-03` | 910PASS，1FAIL，0SKIP | sole fail为此前失败fixture遗留outbox；新增manual worker/retry/recovery/reaccept与历史零动作通过 |
| `human-final-race-04` | 918PASS，0FAIL，0SKIP；exit0，无race报告 | 最终human+stage+M1+knowledge+admin+ordinary idle/reclaim广覆盖race |
| `human-last-source-fence-01` | 283PASS，0FAIL，0SKIP；exit0 | 最后删除不可达stage source锁分支后的workflow/source/structure/iteration/fields/普通stage |
| `human-router-final-source-03` | 135PASS，0FAIL，0SKIP；exit0 | 删除旧stage harness与最后stage source耦合后的路由复验 |
| `human-project-move-red-01` | 2PASS，9FAIL，0SKIP；exit1 | 先锁定缺陷：enabled stage policy 仍阻止人工移出/清空项目，含6个M1模式组合 |
| `human-project-move-green-01` | 22PASS，0FAIL，0SKIP；exit0，无race报告 | 移除专属gate后move/clear、原回执恢复、M1/source负向约束、知识来源与真实PG锁次序全部通过 |
| `human-dto-stage-http-01` | 12PASS，0FAIL，0SKIP；exit0，无race报告 | 新/历史manual知识排除DTO、原创建恢复、普通M1项目删除与delete/submit两种锁次序 |

`go vet ./internal/collaboration ./internal/service ./internal/handler ./cmd/server` 最终源码检查exit0；`git diff --check`当前后端范围通过。`go test ./internal/collaboration -count=1`通过。

同伴报告 `retirement-handler-full5` 完整handler6066具名PASS、53SKIP、0FAIL，含本lane修改的admin creation gate/人工lifecycle回执恢复。最终记录以其实际label/日志为准。

完整router的4项skip：Linux namespace旧共享squad场景（由runtime lane处理）；隔离Redis未配置的PAT cache测试；已删除的旧stage交互harness；M1BrowserFixture交互夹具服务。后者为浏览器会话分配fixture并等待stop文件，并非业务断言；真实M1 HTTP授权/消费/preview矩阵已通过。

## 已记录失败与修复

早期stage fixture有不安全TMPDIR、旧正向producer、旧queue断言和source helper依赖；修复并重跑，不计为通过。`human-final-01`为同伴编辑时fixture field编译失败。`human-final-02`884PASS21FAIL（含父测试）均为fresh DB中fixture错误依赖已存在internal organization，改EnsureInternalOrganization后所有这些用例通过。

`human-final-03`末尾确认16个pending event均已无issue，仅在任务隔离`human_final`库。`human-outbox-audit-02`保存只读分类，主会话确认允许后，所有测试停止时`human-outbox-cleanup-01`仅删除这16个孤立测试event（4created/6edited/6participant）。同伴已修复base fixture的按原actor清理，防止成功fixture在删除source后遗留outbox。未改生产realtime处理、未清理用户历史。最终918个race测试结束后 `human-outbox-audit-final`确认pending orphan event为0，清理修复有效。

## 限制

本lane未执行production Web、真实Desktop、迁移或真实部署；不得用本记录代替主会话相应验证。历史运行事实保留，未盘点实际部署存量。无生产发布或历史数据清理。

## 交叉审查交付

- 迁移890与populated fixture静态复核未发现过早释放或破坏历史的具体缺陷。未授权且未启动且状态/proof/outcome全部匹配的run才确认为never-launched；取得permit但尚无启动报告的run、离线与host运行继续保留reservation与unknown终止事实；混合group不提前settle。populated测试并未逐表快照人工评论/文件，但迁移SQL没有改写这些表。迁移动态运行结果由runtime lane记录。
- Core通用 `/api/delivery-completion-authorizations` 创建/撤销绕过原仅覆盖 `/api/collaboration` 的v1写入gate：已知authorizationId的旧协作草稿可直接POST撤销，未探测服务器合同。已向主会话和frontend提交具体调用链，frontend负责client.ts与回归；普通任务授权不应被这项协作合同阻断。
- 旧manual可变草稿迁移为明确knowledge-excluded意图，已冻结请求保留原payload；execution/target/cancel旧pending分类不再自动重放；缺少v1的详情所有人工mutation能力收紧。未发现额外可复现的数据丢失缺陷。
