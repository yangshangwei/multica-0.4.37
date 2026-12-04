# 独立协作发起人：改动面与迁移策略

> 2026-12-04 最终复核说明：本文保留源码调查和当时建议。D1/D2、首期终态执行历史支持、请求唯一范围、kind 与 wire 字段，以任务当前 `prd.md`、`design.md`、`api-contract.md` 和 `api-wire-contract.md` 为准；旧建议不构成未决需求或实施指令。

日期：2026-12-04。仅源码调查和规划建议；未实施、未运行测试。
已确认决策：D1 整单共享；D2 本次派发人为协作发起人/验收人，原创建人保留历史身份。
该决策取代 transition-boundaries.md 中尚待确认的角色选项，不要求修改原 issue 的 creator_type/creator_id。

## 核心判断

当前“协作发起人”不是独立数据：多处直接从 issue.creator 推导，且 DTO/管理查询默认它一定是人类。
因此仅增加新字段、只改 capabilities，仍会造成错误验收目标、知识权限、通知对象和管理员接管条件。
建议 `issue_collaboration.initiator_user_id` 成为协作发起人的唯一持久权威；处理人继续使用 issue.assignee。
原 issue.creator_type/creator_id 只表达原任务创建归因，不因转换或后续转交改变。

## 十五组关键改动位置

| # | 当前源码位置 | 依赖与规划要求 |
| --- | --- | --- |
| 1 | `server/migrations/571_collaboration_schema.up.sql:2`；`server/pkg/db/queries/collaboration.sql:46` | issue_collaboration 尚无发起人字段，插入只传 issue_id。新增独立列；新建/转换都必须显式写入发起人，sqlc 读取必须带出。 |
| 2 | `server/internal/service/collaboration.go:120`、`:134`、`:324` | ResolveIssueAccess 两处从 issue.creator 计算 Creator；新建路径以 actor 创建 issue。内部 access 应携带明确 InitiatorID/角色；新建时 actor 同时是历史创建人和协作发起人，转换时两者分离。 |
| 3 | `server/internal/collaboration/access.go:99`；`server/pkg/db/queries/collaboration_workflow.sql:5` | Creator 决定移除参与者、正式完成、取消、重开；工作流预锁用户集合也从 issue.creator 取 ID。权限、锁前提示与锁后重读必须用同一 initiator，不能只改最终布尔值。 |
| 4 | `server/internal/service/collaboration_workflow.go:173`、`:182`、`:304`、`:389` | 不可移除/离开、处理人移除后回退、发起人特权均直读旧 creator。应全部针对 initiator；原创建人不会仅因历史身份获得不可移除或管理特权。 |
| 5 | `server/internal/service/collaboration_handoff.go:298`；`collaboration_delivery.go:280`、`:328`、`:407` | 提交验收的目标、验收/退回事件证据与自验收判断绑定 creator。改为 initiator；普通旧状态 in_review 不自动变成有效协作交付。 |
| 6 | `server/internal/service/collaboration_information_state.go:302`；`collaboration_information_repair.go:111`、`:203` | 补信息链及待验收恢复要求回到 creator；必须回到 initiator，包含返回给客户端的 pending_submission.creator_user_id 语义。 |
| 7 | `server/internal/service/collaboration_completion_preview.go:214`；`delivery_completion_collaboration.go:85`、`:138`、`:206`、`:246` | 完成预览 consumer、再授权、管理员提名及实际提交各有独立 creator 检查。预览/确认/消费须一致绑定 initiator，原创建人不能凭旧 consumer 获权。 |
| 8 | `server/internal/service/collaboration_knowledge.go:89`、`:432`；`collaboration_knowledge_view.go:367` | knowledgeManager 和知识 capability 另行计算 creator；应从统一协作身份读取，不能以 ordinary issue 结构独自判断。 |
| 9 | `server/internal/service/collaboration_memory.go:295`；`collaboration_comments_recall.go:63` | 共享上下文发起人权限和评论候选角色再次判断 issue.creator；需改业务角色，但普通评论作者的修改/删除归属保持原值。 |
| 10 | `server/internal/service/collaboration_workflow.go:322`；`collaboration_notifications.go:45`；`collaboration_knowledge_automation_jobs.go:145` | 通知主体按明确 target/有效参与者分发，知识自动化绑定真实 AcceptedBy/actor，并非处处直读 creator。先修提交验收 target 与接受权限；不可把全部历史 actor/recipient 自动改成 initiator。 |
| 11 | `server/pkg/db/queries/admin_collaboration.sql:20`、`:24`、`:53`；`server/internal/service/admin_collaboration.go:181`、`:389`、`:441` | 管理列表、发起人被禁用判据、当前事实比对和回执均绑定旧 creator。必须改为 initiator；否则原创建人被禁用会错误开放接管，或机器创建的转换任务从列表消失。 |
| 12 | `server/internal/service/admin_collaboration_memory.go:112`、`:152`；`admin_collaboration_view.go:300`、`:310` | 管理员上下文清理和原回执恢复校验依赖 CreatorUserID。新回执记录实际 initiator；既有回执保留原字节，并以历史回填保持既有语义。 |
| 13 | `server/internal/handler/collaboration.go:148`、`:155`；`server/pkg/db/queries/collaboration_source.sql:15`、`:35` | 详情要求 issue.creator_type=member 并从其 ID 组装 Creator；来源列表/账号投影也直连旧 creator。必须接受合法机器原创建人，并从 initiator 组装协作发起人显示。 |
| 14 | `packages/core/collaboration/schema.ts:244`；`presentation.ts:14`；`participant.ts:9`；`packages/views/collaboration/workflow.tsx:525` | 客户端 creator 同时控制验收、自验收、参与者操作及文案。API 应继续表达一致业务发起人，原创建人另作历史归因；不能一个字段在不同页面表达不同身份。 |
| 15 | `server/internal/service/collaboration_runtime_handoff.go:161`；`server/internal/service/collaboration_work_issue.go:311` | 保留 runtime 协议内 CreatorID 是业务权威快照；个人办理普通 issue 的 CreatorID 是实际创建归因。前者审查新投影来源但不恢复退役运行；后者保持原行为，不能机械全局替换。 |

上表为关键调用面，不代表替换名单穷尽；实施时必须复查所有协作路径的 CreatorID/CreatorType/creator_id 引用。
知识自动化的已验收者、普通子任务创建类型、聊天创建者、评论作者均各有独立语义，不能用批量文本替换处理。

## 统一权威来源

1. `issue_collaboration.initiator_user_id` 为不可空的人类账号 ID；来源成员与账号状态仍实时判断，不把“发起人”当成永久可操作。
2. 普通创建协作：initiator=本次创建人；原位转换：initiator=本次已认证派发人；客户端不能任意指定其他发起人。
3. 转换事务保留原 issue.creator，并创建 initiator 与 handler 的有效参与关系；原创建人是否成为参与者按最终共享/邀请合同处理。
4. 权限只比较当前 actor 与 initiator；禁止 `actor==initiator || actor==issue.creator`，也禁止缺字段时运行时回退到旧 creator。
5. 访问、锁集合、交付 consumer、知识角色、管理员判据都从同一已授权快照取得身份，避免一部分查新字段、一部分拿普通 issue 推导。
6. 现有内部 Creator 布尔量应统一改名或明确为业务 Initiator；无论选哪种命名，不能让数据来源依调用者不同。
7. 外部 API 现有 `creator`/`creator_user_id` 已承担协作发起人的业务含义，可保持字段兼容并统一投影为 initiator。
   若新增明确的 `initiator` 字段，旧字段只能是同源只读投影，不能形成第二个授权字段；客户端写权限仍由服务端能力决定。
8. 需要展示“原创建人”时，使用独立、明确的历史归因字段，保留 member/agent 类型；不得让旧客户端误把它当作验收人。
9. 机器创建的原任务转换后仍是合法协作；详情、来源列表和管理员查询不能继续要求普通 issue.creator_type=member。
10. 发起人不随 handler 转交而改变；其被禁用后的处理仍走现有专门管理合同，只把该合同的对象换成 initiator。

## 历史回填与发布边界

- 用新的正向迁移增加列并一次性回填已有协作：已有合法记录的 initiator=原 issue.creator_id。
- 回填核对 creator_type=member、对应账号记录存在；禁用账号也保留原 ID，不能为了“可用”改成管理员或当前处理人。
- 异常的缺失/非人类历史创建者须被列为迁移异常并按现有修复流程处理；不能猜测替代者或授予新账号权限。
- 回填不改 issue.creator、participation 的撤销状态、旧交付事件、通知、consumer、原请求回执或已冻结的运行记录。
- 列回填和合法性校验完成后建立非空约束；业务写入同时显式填写 initiator，不以数据库默认值从当前会话猜身份。
- 不加外键；若实际查询需要新索引，单独单语句 `CREATE INDEX CONCURRENTLY` 迁移。没有查询需求不预先增加索引。
- 协调服务版本发布：旧服务仍用 issue.creator 授权，不能在旧/新实例混用期间开放角色已分离的转换。
- 先完成全量回填及全部读写权威切换，再开放三个入口；这期间不依赖永久双读/双重授权兜底。
- 原请求恢复保持原始结果；新转换发起人从该次唯一成功请求冻结，不因重试者、当前负责人或回放时状态改变。
- 一旦存在 initiator!=issue.creator 的任务，降级到旧授权服务或删除新列会恢复错误权限，必须拒绝该降级。
- 需要回滚时关闭新增转换入口并保留新身份字段与正确读取/授权路径，不能覆盖原创建者来“兼容”旧版本。

## 必需验收边界

- A 创建普通任务、B 派发、C 处理：B 验收/退回/取消/重开；A 仅凭历史创建身份不具备这些权限。
- 同样验证 Agent 创建原任务、B 派发、C 处理，详情/列表/管理投影正常，原 Agent 归因不丢失。
- B=C 使用正式自验收；C 提交时目标为 B；移除 C 后回退到 B；B 不能被普通移除或退出。
- A 被禁用而 B 有效不开放管理员接管；B 被禁用才满足对应前提，A 的状态不能替代 B。
- 知识管理、上下文发起人操作、补信息恢复、完成 consumer 与 UI capability 采用相同角色；通知不发错 A。
- 老协作回填后权限、原交付证据、旧请求回执与历史事件字节不变；撤销参与者不会被迁移重新加入。
- 发起人/来源撤权与转换提交两种顺序、失去响应重放、机器凭据伪装派发人都必须有真实事务边界证明。

规划建议：将上述身份切换作为转换 owner 的共同前置工作包，完成后才实施分拣/普通/迭代入口，避免界面先暴露不完整授权。
