# 原位转协作协议 v1（规划合同）

Status: final planning review; the routes, capability and conversion records below are new work, not deployed APIs. D1=整单共享，D2=本次派发人发起并验收。现有新建协作接口继续用于迭代页新建。

精确响应字段、可空性和回执 code 见 `api-wire-contract.md`，与本文共同构成 W1/W2 的接口基线。`research/` 是源码调查和旧建议，不能覆盖这两份当前合同；实施准备与验证门见 `implementation-readiness.md`。

## 1. Common rules

- 仅认证人类账号可以转换；预览/准备/提交要求当前来源空间成员权限和协作创建开关，不能借机器凭据或 Agent header 代理审核。
- 客户端必须观察到 `conversion_version: 1` 和既有 `human_delivery_version: 1`，能力不是授权；每次提交仍在锁内校验。缺失能力时保留普通任务，不以普通 PATCH 模拟转换。
- UUID 使用规范 UUID，版本用正整数字符串，所有输入 strict schema、未知字段拒绝。任务路径先解析为实际 ID，后续写入不得用未经解析的外部标识。
- 版本字符串采用无前导零的十进制 `1..9223372036854775807`，由数据库 BIGINT 直接格式化。客户端原样保存、比较、回传，不从普通任务/分拣旧 DTO 的 JSON number 推导，也不经 JavaScript Number 中转；旧 API 不在本次范围内改型。
- 修改使用 `Idempotency-Key` UUID；在本转换命名空间内，唯一作用域为 actor + source workspace + issue + request_id，**跨 operation kind 唯一**。`operation_kind`、目标 `preparation_id`（如适用）及规范化载荷参与原请求指纹，不参与唯一键；任一变化均为 `409 idempotency_conflict`。相同 key/指纹返回同一结果，准备创建、每次 advance、cancel 和最终转换各使用独立 key。既有新建协作合同不因此改变。
- 协作发起人由提交时认证 actor 推导，客户端不发送 initiator/creator。普通创建字段不变，协作权限唯一来自 `issue_collaboration.initiator_user_id`。
- 准备与提交分离，GET 不会触发文件复制、接纳、转换或发送通知。查询无业务写入；快照令牌可由服务端签发，并由准备请求显式持久化。

## 2. Planned endpoints

以 workspace issue 路由为转换命名空间，确保原任务在尚未具有协作关系时可使用；转换完成后的正文与工作流使用既有协作接口。

| Method and route | Purpose |
| --- | --- |
| `GET /api/issues/{id}/collaboration-conversion/options` | 当前权限、准入、目标人选择所需 context、观察版本、全量资料统计与快照令牌 |
| `GET /api/issues/{id}/collaboration-conversion/materials?snapshot_token=...&section=...&cursor=...` | 在同一快照令牌下读取完整描述、分页历史评论、文件与可披露子任务摘要；过期/变化拒绝继续拼接 |
| `POST /api/issues/{id}/collaboration-conversion/preparations` | 固定原任务快照和全量资料清单，建立私有准备身份；不转换任务 |
| `GET /api/issues/{id}/collaboration-conversion/preparations/by-request/{requestId}` | 准备创建响应丢失、尚未知 preparationId 时，按调用人的原创建 key 恢复准备身份 |
| `GET /api/issues/{id}/collaboration-conversion/preparations/{preparationId}` | 当前准备进度、逐项阻塞和最终待确认快照；仅原准备人和当前来源权限 |
| `GET /api/issues/{id}/collaboration-conversion/preparations/{preparationId}/files?cursor=...` | 同一 preparation revision 的完整文件进度分页；变化拒绝拼页，仍要求当前内容权限 |
| `GET /api/issues/{id}/collaboration-conversion/preparations/{preparationId}/files/{sourceAttachmentId}/content` | 原准备人受控预览已准备字节，逐次验证原任务权限、准备状态和归属；不暴露内部 draft 或存储 URL |
| `POST /api/issues/{id}/collaboration-conversion/preparations/{preparationId}/advance` | 有界、幂等地准备下一批文件；未知批结果先查询，不启动重复尝试 |
| `POST /api/issues/{id}/collaboration-conversion/preparations/{preparationId}/cancel` | 标记未消费准备取消；不直接删除未知提交可能绑定的文件 |
| `GET /api/issues/{id}/collaboration-conversion/preparations/{preparationId}/operations/{requestId}` | 恢复本人的原 advance/cancel 结果；区分某次请求的结果与当前实时进度 |
| `POST /api/issues/{id}/collaboration-conversion` | 原子完成普通转换或接纳并转换，使用已确认的准备快照 |
| `GET /api/issues/{id}/collaboration-conversion/operations/{requestId}/result` | 查询本人任一种转换写操作的无正文原结果，含 operation_kind；未完成/不存在不能推断为失败 |

结果恢复路由必须先以当前认证 actor 查询其持久原请求身份；不能被通用来源成员中间件挡住“失去来源权限后的本人无内容回执”。该例外不授予准备内容或任务读取权，不存在/他人的结果不可区分。路径使用原 issue UUID，不重新依赖已删任务的可读编号。来源通过原 `X-Workspace-ID` 显式选择，服务端只将其与回执归属比较；该恢复分支不要求当前来源成员资格。认证仍必需，账号本身已不能认证时只显示重新登录，不尝试匿名查询。

### Operation identity and receipt decoding

- 固定 kind：`preparation_create | preparation_advance | preparation_cancel | conversion_commit`。由写入端点决定，客户端不能改写。`convert` 与 `accept_and_convert` 是 commit 的载荷 mode，不另设请求唯一范围。
- 所有已完成回执共同包含 `protocol_version: 1`、`request_id`、`actor_user_id`、`source_workspace_id`、`issue_id`、`operation_kind`、`outcome`、`code`；advance/cancel/commit 还必须匹配原 `preparation_id`。create 成功时首次返回生成的 `preparation_id`。客户端按 kind 判别 schema 并核对完整原请求身份，不通过 HTTP 状态或当前准备进度猜测结果。
- create/advance/cancel 成功的 `outcome` 分别为 `preparation_created | preparation_advanced | preparation_cancelled`，含该次操作完成时的 `preparation_revision` 和 `preparation_state`；这不是当前实时进度，实时内容另 GET。commit 成功见第 4 节；每一种操作都可有持久 `rejected` 回执。
- 通用 result GET 无 kind 参数，因为唯一键已跨 kind 排他；按所存 kind 返回无内容回执。客户端遇到 kind、source、issue、actor 或 preparation 不符时进入身份冲突状态，保留原请求并禁止当成功、拒绝或 absent 处理。
- 专用 `preparations/by-request` 只接受该 key 原 kind=create；`preparations/{preparationId}/operations/{requestId}` 只接受匹配 preparation 的 advance/cancel。不匹配返回 `409 operation_identity_mismatch`，不伪装 absent，不改写记录。失去来源权限时这些恢复路由也最多返回同一无内容回执；只有单独的准备详情/材料 GET 需要当前内容权限。
- 202 `operation_incomplete` 与 404 `operation_not_found` 的严格 envelope 均含 `protocol_version`、`request_id`、`actor_user_id`、`source_workspace_id`、`issue_id` 和对应 `code`；202 另含已存 `operation_kind` 与目标 preparation（如适用），404 不伪造未知 kind/preparation。客户端与自己的待恢复记录绑定，非此 envelope 的普通 404/代理错误页仍为未知。不存在或其他 actor 的请求均使用相同 not-found 形式。

## 3. Preview and preparation

Options 以一致读取快照输出：`protocol_version: 1`、`conversion_version: 1`、`human_delivery_version: 1`、`source_workspace_id`、`issue_id`、`expected_issue_revision`、`admission_status`、`eligible`、有界 `blockers`、`snapshot_token`、评论/文件数量与总字节、原创建人、将承担验收的当前 actor、当前项目/迭代最小引用。两项能力由这一次响应共同提供，不从另一服务器/账号的缓存拼接。无权限时不能泄露资料或私有映射。

材料分页必须绑定同一快照和分区游标链，不将前 32 项当完整清单。描述提供完整当前正文；评论保留作者/时间及回复内容；文件返回全部分页项与来源；摘要仅返回既有引用规则允许披露的内容。响应必须给出分区总数、next_cursor 和完成标识，让 UI 能区分“加载更多”与完整结束。预览可展开逐项核对，不能只有计数；普通运行日志与私有开发关联不列为可共享资料。

处理人候选复用既有 `user_id/name/avatar_url/external` 合同，以姓名和外部协作者标记展示身份，不新增对方工作空间名称，也不由姓名猜测空间归属。来源空间仍是原任务空间。

准备创建体：`expected_issue_revision`、`snapshot_token`。服务端枚举并保存完整原描述/评论版本、文件和结构摘要；接收人未获得任何访问权。状态：`preparing | ready | stale | blocked | cancelled | consumed`。POST 返回 201，精确重放 200；可恢复进度 GET 返回 200，未知响应保持原 key。

Advance 与 cancel 输入均为 `expected_preparation_revision`；客户端不传任意文件 URL/目标文件 ID。处理预算为最多 32 个文件、串行读取加有界字节/时间预算；预算耗尽保持 preparing，不代表整单不可支持。单文件沿用 100 MiB 上限，超过/不可读取则明确阻塞。0 个文件也必须完成内容/角色预览与确认。

准备创建和每次 advance/cancel 均在第 1 节的跨 kind 唯一范围保存确定结果与指纹；准备创建丢响应先按原 key 取回 preparationId，批次丢响应查该批原结果，不能用“当前进度变了”推断某次请求成功。未知上传尝试保留其持久对象身份，显式继续时先核对，不重复生成副本。准备内容恢复始终要求当前来源成员权限；失权后最多返回本人的无内容请求状态，不能泄露文件清单。

复用来源空间人类 draft，N 个文件拆为 ceil(N/32) 个 draft；每个原附件只导入一次，多个引用独立保留。目标文件的 human uploader 表示导入者，新增可选的 `import_origin` 元数据保存原类型/作者、原时间、原附件标识（仅在本任务合法共享范围内）；不伪造 Agent run/attempt。现有人类/运行附件来源约束不放宽为任意空字段。

这些 draft/附件必须持久保留给唯一 preparation，不能当成任意 source-scoped draft。通用 upload/discard/create/bind/deliver 与未绑定文件 metadata/list/content/download/native capability 均识别保留关系并拒绝旁路；只有转换 owner 可推进、取消和整单绑定。预览通过上表专用 content GET，要求原 actor、当前来源及原任务读取权、未取消/未过期且非 stale 的准备、已完成的单项映射；GET 不创建或刷新准备。consumed 后只走既有协作当前权限读取，不再用准备读取权。失权、删原任务或取消后的缓存和下载凭证不能继续取字节。不得把一份 draft 同时交给多个准备消费。

来源字节只通过已配置 `Storage.GetReader` 读取，严格验证存储 URL 到所属对象的映射，拒绝宽松取 basename 和任意网络抓取。来源为已登记的附件行，不从 Markdown 外链下载。准备按真实字节校验长度、摘要和安全名称；对象尝试先写持久记录，再上传密文。

全部材料 ready 后，GET 返回 `preparation_id`、`preparation_revision`、`confirmed_snapshot_token`、全量统计及导入映射预览。任何描述/评论/文件/披露摘要变化令快照 stale，需重新准备和明确确认；保留用户选择的处理人和接纳字段，不自动重提。UI 展示变化摘要及完整新正文/评论/文件/可披露摘要，清除旧共享确认；重新读取、完成新准备并由用户再次确认后才能提交。0 个文件同样需要完整内容确认；33 个及以上显示全量数量和分批进度，不因首批 ready 而解锁。

最终 token 继续使用 materials 路由读取固定全文和准备文件映射，不能与源预览 token 混页。未消费准备过期表示为 `state: "stale", reason_code: "preparation_expired"`。分拣快照同时绑定会影响已展示接纳值或资格的默认值/设置观察；相关变化返回 revision_conflict 并重新核对，不能静默采用新默认，也不因无关目录项新增要求重新准备。

## 4. Commit payload and success

严格区分两种 mode：

- `convert`：正式未结束普通任务；不接受接纳字段、项目/迭代改写或任意协作 initiator。
- `accept_and_convert`：pending 分拣任务；`acceptance_fields` 复用接纳的准确子集：`status`、`priority`、`project_id`、`label_ids`、`start_date`、`due_date`、`current_iteration_id`，选择迭代时同时提交 `acceptance_fields.expected_iteration_revision`（该版本字段也是允许的子集）。普通 assignee、title、description 和其他未知字段拒绝；处理人由协作 `handler_user_id` 单独授权。标题/描述保持所确认的原任务快照，需修改时先普通编辑再重新预览。
- 接纳选项来自当前来源设置：状态限有效的 backlog/todo 类，要求优先级时不能选 none，项目/标签须在有效目录，开始日期不得晚于截止日期；复用既有字段的必填、null、格式与引用校验。显示逐字段错误并保留输入。“不安排迭代”发送 `current_iteration_id: null` 且不带 expected revision；非空迭代必须与来源匹配且版本当前，过期需重新确认。缺省字段沿用既有接纳设置，不硬编码第 24 期。

公共字段：`protocol_version: 1`、`mode`、`expected_issue_revision`、`preparation_id`、`expected_preparation_revision`、`confirmed_snapshot_token`、`share_scope: "whole_task"`、`sharing_confirmed: true`、`handler_user_id`。工作空间通过当前请求 scope 与原 issue 绑定。单项准备阶段不修改最终提交载荷；明确拒绝后修正输入用新的提交 key。

成功返回 HTTP 200 的严格回执：`protocol_version`、`request_id`、`source_workspace_id`、`issue_id`、`actor_user_id`、`operation_kind: "conversion_commit"`、`outcome: "converted"`、`code: "issue_converted"`、`mode`、`preparation_id`、`event_id`、`event_seq`、`issue_revision`、`collaboration_revision`。所有身份必须与原请求对应。原结果 GET 返回完全相同的结果；任务详情另按当前协作权限读取。

在同一事务中：锁后重查当前身份/准入/执行/资料 → 记录 before 迭代事实 → 分拣接纳（如适用）→ 设置人类 handler 与独立 initiator → 创建协作关系/两位参与者去重/session → 逐 draft 一次绑定全部准备文件和评论引用 → 记录迭代真实事实 → 单次转换/审核事件、通知 outbox 和原请求结果。任一步失败不提交半完成业务。

成功 UI 按原请求 mode 与已确认归属分支：普通转换显示“原编号、项目和迭代已保留”（原无迭代则显示“仍未安排迭代”）；分拣显示“原编号已保留，已按接纳设置归入项目和所选迭代”，无项目/无迭代时分别据实说明；迭代新建使用其新编号。handler=actor 显示“由你处理；完成后记录结果并完成正式自验收”，其他人处理才显示“对方提交结果后，由你验收或退回修改”。这些文案不代表已经正式交付。

不新建 Issue，不递归转换子任务，不更改原 creator，不自动启动 Agent。普通转换不 leave/rejoin 迭代；分拣接纳加入一次；通知只在首个成功提交后投递。已转换任务再次收到旧普通写请求时，服务必须在实际写入/锁后重新分类。

## 5. Refusals and recovery

| HTTP | Code / condition | User-visible behavior |
| --- | --- | --- |
| 400 | `invalid_request` | 输入无效，保持用户输入；不创建业务记录 |
| 403/404 | 当前账号/来源/任务权限不足 | 不泄露对象，清理当前失权视图；本人原结果恢复仍独立 |
| 409 | `idempotency_conflict`, `operation_identity_mismatch` | 不改原请求，不解释成原操作失败或 absent；按原身份恢复 |
| 409 | `revision_conflict`, `preparation_stale` | 重新读取并明确确认，不能自动覆盖版本 |
| 409 | `triage_review_required`, `conversion_state_unsupported` | 显示当前审核/生命周期状态，不能越过既有处理 |
| 409 | `issue_already_collaboration` | 当前权限允许时进入已有协作；不认为另一请求证明自己请求成功 |
| 409 | `conversion_execution_pending` | 原普通执行尚未明确结束，保留原任务 |
| 409 | `conversion_unavailable` | 含不可披露的私有关联阻塞；不返回关系存在、所有人或原协作 ID |
| 409 | `preparation_not_ready`, `attachment_unavailable` | 资料准备未完成或有不可读取文件，不能部分转换 |
| 409 | `preparation_expired`, `preparation_cancelled`, `preparation_consumed`, `preparation_operation_pending` | 分别表示准备过期、已取消、已消费、仍有已认领操作；按原回执/当前准备状态处理，不猜测转换失败或清理对象 |
| 409 | 持久回执 `authorization_changed` | 仅已合法认领操作的后台恢复发现当前授权失效；撤下内容，仅可查询本人无内容结果，不授予重提权 |
| 409 | `recipient_unavailable` | 保留表单，重新选择有效接收人 |
| 503 | `collaboration_unavailable`, `storage_unavailable` | 显示服务不可用；不猜测是否已有提交 |

已验证 actor/source 且事务确实保存的业务拒绝可返回含 `outcome: "rejected"` 的原回执；只有明确识别、身份匹配、已完成的回执才解除当前提交锁定；原 key 永久归属原请求，不得复用为新意图。认证/传输/数据库故障、503、畸形响应、缺失/未完成结果均不是持久拒绝证明。禁止把所有 HTTP 4xx 自动当已知结果。

四种成功 code 依次为 `preparation_created`、`preparation_advanced`、`preparation_cancelled`、`issue_converted`。已完成 result GET 一律 200，body 与原持久成功/拒绝回执完全一致；不靠 GET 的 HTTP 200 判断业务成功。严格拒绝字段及 code 清单见 wire 合同。准备文件确定失败时该 advance 保存 rejected/attachment_unavailable，准备进入 blocked；未形成确定结果的暂时存储故障仍为 incomplete。

未完成 GET 返回 202 `operation_incomplete`；无记录 404 `operation_not_found`。两者均不自动再 POST 或换 key。只有收到身份匹配的 not-found envelope 后，用户可显式选择“以原请求继续”，使用冻结载荷和原 key；absent 不是可自由编辑的新请求，晚到的原请求仍由同一 key 去重。确定拒绝后可保留输入并修正，新提交使用新 key。断网重载/账号切换不把旧响应写入新账号或新服务器的缓存。

### View closure, cancellation and unknown results

- 面板开关与操作生命周期独立。关闭按钮、Esc 与允许的遮罩关闭均只隐藏视图；提交中和未知结果时按钮统一为“关闭”，不得取消回调、解除原请求锁定、清空请求或回到 ready。回执可以在后台落定，但不能重新弹出已关闭面板；重开同任务先恢复该操作。
- 发送前先持久保存原 key、kind、目标与冻结载荷，恢复记录按 server/actor/source/issue 隔离。卸载、关闭、刷新或换入口均不能绕过待确认操作；持久化失败禁止发送。请求状态属于 core 恢复记录，服务端内容仍由 Query 管理，不存入视图开关。
- 账号或服务器 A→B→A 切换保留 A 的未决转换恢复记录，不复用删除其他身份全部记录的通用草稿清理器。退出/失权时移除受限内容、表单显示和旧回调，保留原身份下的 key/kind/目标及不含正文、评论、文件名/字节的冻结请求字段（ID、版本、token、mode、确认值与接纳值）；其他身份不可读取或展示。回到原身份先 GET 原结果，恢复内容权限后才可按原载荷显式继续；不能重新生成 key，也不能凭旧 token 获得内容权。已明确完成的记录可按原身份清理；存储损坏时阻止新派发并显示恢复错误，不伪造 absent。
- “取消未提交准备”是独立显式操作：只在无在途/未知准备操作、无任何待确认 commit 时可用，以新 key 调用 cancel，并等待其确定结果。取消丢响应也先查询 cancel 的原结果；已 consumed 或 commit 可能绑定的准备不可清理。服务端按相同准备/操作锁序拒绝与提交竞争的取消。关闭本身永不调用 cancel。
- 查询仍未完成：继续锁定原请求，可再次查询/关闭；明确拒绝：显示具体理由、保留输入并允许修正；明确 absent：只允许原 key/载荷显式继续；失去来源内容权限：撤下正文/评论/文件及相关预览，仅保留本人无内容回执查询。失权后不显示重提、编辑或准备取消，恢复当前权限后先刷新准入与资料。

## 6. Durable data and lifecycle

- `issue_collaboration.initiator_user_id`：一次迁移回填旧协作的真实原人类发起人，新建/转换显式写入。旧事件和回执保持原字节；禁用账号保留 ID，不猜替代者。
- 准备记录：actor/source/issue/request/hash、固定快照和 manifest、revision/state/expiry；行级文件映射含原作者/时间、draft/upload request/target attachment、真实摘要和尝试状态。
- 原结果：使用现有 operation 原则但新增上述四种 kind 与解码器，不能冒充既有协作 `create`。数据库唯一约束为 `(actor_user_id, source_workspace_id, issue_id, request_id)`，不含 kind 或 preparation_id；原指纹保存 kind、preparation 及规范载荷。保留已删任务的无内容结果，不能重放再创建。
- 准备取消/过期只回收明确未绑定、无未知提交的自身对象；先持久认领清理，再删除字节，失败可重试。GET 不清理。清理 owner 使用既有后台服务模式，不引入新依赖。
- create/cancel/commit 的操作占位、业务变更或确定拒绝、最终回执在同一数据库事务完成；不单独提交一个没有恢复 owner 的永久 incomplete。数据库提交结果未知时以原唯一键查询数据库事实，不再执行新意图。
- advance 的持久认领包含本次固定文件集合、原 key/指纹、租约到期时间、单调代次和稳定对象尝试身份。同一准备最多一项未完成 advance；其间不同 key 的推进、取消或 commit 不得越过它。文件 I/O 不持有业务长锁；落定时核验租约代次、当前权限及准备版本，旧 worker 晚到不能发布有效映射或回执。
- 后台恢复 owner 只扫描并接管已认领且租约过期的原批次，核对对象/摘要后完成该原操作；不启动下一批、不接纳、不自动 commit。后台重试同一有界批次，不扩大原清单。持久文件/权限拒绝落原 key 的无内容 rejected；临时存储或数据库故障保留 incomplete，采用有上限的退避间隔并记录可诊断的操作 ID/租约/错误类别，不把重试次数耗尽当作未提交证明。服务启动注册该恢复 owner 与清理 owner 是 W1 必需交付，恢复完成后才允许新批次。
- 新索引按需要逐条 CONCURRENTLY；无外键或级联；迁移编号实施时分配。停止旧 writer 后升级，开放转换前全部授权读写切换到 initiator，禁止旧服务与新服务混用角色已分离的数据。

## 7. Required cross-layer examples

- A 创建、B 派发、C 处理：原任务 creator=A，协作 creator 投影=B；C 提交给 B，A 不因历史作者身份能验收；B=C 走既有自验收。
- Agent 创建、B 分拣接纳、C 处理：保留 Agent 署名，同时详情、来源列表、管理和知识流程识别 B。
- 33 或更多旧附件：分多个 draft 准备，最终同事务全部绑定；任一批失败保留原业务状态，恢复不重复制成功项。
- 普通编辑/新增附件/延迟执行与转换两种提交顺序：先发生者决定最终校验或后写拒绝，不能让新参与者读取未确认旧资料或让普通执行借协作写入。
- 旧协作回填、旧客户端连接新服务器、新客户端连接旧服务器：原任务行为与既有回执保持；不支持新能力的客户端无法绕过服务器权限。

## 8. Planning correction examples (C1–C6 / G1–G5)

- 同 actor/source/issue/key 先 advance 后 cancel：第二次 409，通用 GET 始终返回 advance；不同 preparation 复用同 key 同样冲突。精确 advance 重放不得再次导入文件，typed GET 指错 preparation 返回 identity mismatch。
- commit 响应未知后关闭、重开、刷新与切入口：仍查询同一 key；按钮关闭/Esc 均不撤回提交，后台完成不强制重开。prepare create 和 advance 丢响应也必须可查各自原结果。
- 分拣加入本期、选择不安排迭代、普通转换保留已有/空迭代四种成功文案均跟随真实归属；self 与他人处理的成功文案分开。
- 迭代新建沿用既有创建 API/schema/草稿/附件与完整字段。仅空新草稿自动预填来源和本期；已有草稿不静默覆盖，需显式“应用本期”且更新版本，待恢复创建请求保持原载荷，先查原结果。
- 未知 kind、错误 preparation、缺失身份字段、泛化 404/403/503 均不能解除原请求锁定。旧服务缺少 conversion 能力时保留普通接纳/编辑；已有协作走既有转交且不解释为另一原请求已成功。
