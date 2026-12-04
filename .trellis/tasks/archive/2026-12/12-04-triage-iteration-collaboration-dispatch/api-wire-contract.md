# 转换协议 v1：W1/W2 字段合同

日期：2026-12-04。**新增待实施合同，任务保持 planning；不是已部署 API 或产品验证结果。** 本文细化 `api-contract.md` 的字段、判别条件和读取路径，两者共同约束 W1/W2。业务范围仍以 PRD/design 为准；研究文件中的早期命名不能覆盖当前合同。迭代页新建继续使用既有创建合同。

## 1. 类型与复用来源

除标明 optional 的字段外均必传；`null` 与省略不同。新请求及结果 envelope 严格解码，拒绝未知字段、错误类型和不满足关系约束的值。内容读取失败不能以空数组/空正文伪装完整资料；采用 `parseWithFallback(..., null)` 并将 null 视为不可用，不合成成功。

| 类型 | wire 定义 |
| --- | --- |
| UUID | 规范小写 UUID 字符串；系统作者允许既有全零 UUID，不用于人类账号授权 |
| Version | 复用 `packages/core/collaboration/version.ts` 的 `positiveVersion`：无符号、无前导零十进制字符串，范围 1..9223372036854775807；JSON number 不接受 |
| Count | JSON number，非负安全整数；不是 revision；单页/文件数超过可表达范围时明确失败，不截断 |
| Instant / Date | 带时区 RFC3339 字符串 / 真实 `YYYY-MM-DD` 日期 |
| Token / Cursor | 非空不透明字符串；由服务端签发/校验，客户端原样回传，不解析生成业务身份 |
| Mode | `convert` 或 `accept_and_convert` |
| Kind | `preparation_create`、`preparation_advance`、`preparation_cancel`、`conversion_commit` |
| PreparationState | `preparing`、`ready`、`stale`、`blocked`、`cancelled`、`consumed` |
| Priority | 既有 `none`、`low`、`medium`、`high`、`urgent` |
| Admission | 既有 `pending`、`accepted`、`not_required`、`rejected`、`duplicate`；未知值不可派发 |

数据库 `issue.revision` 已是 BIGINT，普通 Issue/triage API 当前以 JSON number 返回；新增转换 Options 必须从数据库 int64 直接序列化为 Version，W2 只保存并回传此字符串，不经旧 DTO 的 number 转换。无需改变普通 API。`event_seq` 及本协议所有 `*_revision` 同样用 Version；空值不能用 `"0"` 代替。

复用以下现有形状和目录 owner，不新建一套项目/标签/人类账号目录：

- `CollaborationSourceStructureSchema`、`CollaborationSourceOptionsSchema`、`CollaborationFieldCatalogSchema`（`packages/core/collaboration/schema.ts`）；后端对应 `collaboration_source_fields.go`、`collaboration_fields.go`。
- `CollaborationCreationOptionsSchema.fields`（`creation-schema.ts`）的 labels/properties/statuses/default_status/source_options 形状；分拣状态目录进一步限制为 backlog/todo。
- `TriageSettingsSchema`（`packages/core/api/triage-schemas.ts`）及现有字段默认/校验逻辑；其旧 number revision 仅作既有设置展示，不作为转换请求版本。
- 人类账号使用 `CollaborationAccountSummarySchema`；候选搜索/精确解析复用现有 recipient API 和 `CollaborationRecipientSearchSchema` / `CollaborationRecipientSchema`。转换前传 `source_workspace_id`，不能以尚非协作的 `issue_id` 调协作访问入口。source-member 搜索结果 `external` 必须是 boolean；通用搜索允许 null 的隐私语义不改。

历史署名 `OriginActor` 为 `{type: "member"|"agent"|"system", id: UUID, name: string|null, avatar_url: string|null}`。评论作者还接受合法的 `type: "plugin"`，保留插件安装 ID；来源为既有 Plugin Action 评论接口，不能因转换丢弃或改署名。账号/Agent/插件显示名不可用时保留 type/id，name 可为 null，不能代填派发人。原任务 creator 仅 member/agent；文件沿用 OriginActor 类型。此归因投影不授予任何能力。

## 2. Options

`GET /api/issues/{id}/collaboration-conversion/options` 成功 HTTP 200。基础身份全部与实际解析后的 Issue 匹配；来源由 `X-Workspace-ID` 选择。必须先验证当前人类/来源内容权限，无权时不返回以下正文或阻塞细节。

| 字段 | 类型 / 约束 |
| --- | --- |
| protocol_version / conversion_version / human_delivery_version | 各为字面量 `1`；human_delivery_version 由当前后端既有人类交付能力发布，与 CreationOptions 同源；不能要求普通任务先取得协作详情 |
| source_workspace_id / issue_id / actor_user_id | UUID |
| source | 复用创建 source 的 `{id: UUID, name: string, slug: string}`，id=source_workspace_id |
| expected_issue_revision | Version |
| admission_status / status / status_category | Admission / 非空现有状态 key / 既有七类状态枚举 |
| eligible | boolean；仅为预览结果，不能替代提交锁内授权 |
| mode | Mode 或 null；pending 对应 accept_and_convert，accepted/not_required 对应 convert；其他情况 null |
| blockers | 去重 BlockerCode 数组，最多为下列枚举项数；eligible=true 时必须为空，false 时至少一项 |
| snapshot_token / snapshot_expires_at | Token 或 null / Instant 或 null；eligible=true 时均非空；false 时均 null |
| original_creator | OriginActor，type 仅 member/agent |
| initiator | 既有 AccountSummary，user_id=actor_user_id，external=false |
| source_structure | 既有 CollaborationSourceStructure；issue_revision=expected_issue_revision；现有项目/父任务/迭代/stage 为事实，不因此可编辑 |
| material_totals | MaterialTotals 或 null；eligible=true 时必有，false 时 null |
| acceptance_context | 下述对象或 null；仅 eligible=true 且 mode=accept_and_convert 非空 |

`BlockerCode`：`collaboration_unavailable | triage_review_required | conversion_state_unsupported | issue_already_collaboration | conversion_execution_pending | conversion_unavailable | attachment_unavailable`。未知 code 或不一致的 eligible/blockers 必须使转换不可用。私有关联统一 `conversion_unavailable`，不含所有人、关联 ID、存在性子原因。没有选接收人不属于预览 blocker；接收资格在明确选择和提交时检查。

`MaterialTotals`：`{description: 1, comments: Count, files: Count, child_summaries: Count, file_bytes: Count}`。file_bytes 为已登记文件大小之和，准备时仍须验证实际字节；相同文件多处引用只计一次。

`acceptance_context = {settings: TriageSettingsSchema, fields: ExistingCreationFields, defaults: AcceptanceValues}`。fields 来自同一来源目录快照：statuses 仅有效 backlog/todo，default_status 与 settings.acceptance_status 一致且在列表中；若不存在合法默认，不伪造值，返回 eligible=false、conversion_state_unsupported。既有 settings 的普通责任人设置不替代明确的协作 handler。

`AcceptanceValues` 是所有展示值物化后的 `{status: string, priority: Priority, project_id: UUID|null, label_ids: UUID[], start_date: Date|null, due_date: Date|null, current_iteration_id: UUID|null, expected_iteration_revision?: Version}`；labels 去重，非空迭代当且仅当带 expected revision。默认值复用当前分拣 owner（候选项目、原 priority/标签/日期、当前接纳状态）；未指定迭代默认为 null。新 UI 应提交全部展示值，API 仍允许下文明确的省略语义。

`snapshot_token` 绑定 actor/source/issue/revision、全量资料摘要、可披露摘要，以及会影响已展示/确认接纳值及其资格的默认值、设置和引用观察。只有这些相关值或资格改变才返回 revision_conflict 并重新展示核对，不能把已展示字段静默换成新默认；无关目录新增、无关设置变化不使本次快照失效。资料变更按 preparation_stale 处理。

能力发现仅通过此只读 Options。缺路由/缺 version/未知 version 时不开放转换，普通行为保持；不能把旧服务普通 404 当作 operation_not_found。既有创建 Options 的 human_delivery_version 可作提示，但不能代替 conversion_version。

## 3. 完整材料分页与预览

`GET .../materials?snapshot_token=TOKEN&section=SECTION&cursor=CURSOR`。section 必填，枚举 `description | comments | files | child_summaries`；首屏省略 cursor，不传空字符串。每页至多 100 项，服务端可按响应大小缩小页；描述为单个完整项，不截断正文。分页令牌绑定 actor/source/issue/snapshot/section 及链位置，错误分区/串链返回 400 invalid_request，快照失效或内容变化返回 409 preparation_stale。

每页 envelope：`{protocol_version: 1, actor_user_id: UUID, source_workspace_id: UUID, issue_id: UUID, snapshot_token: Token, section: Section, total: Count, items: SectionItem[], next_cursor: Cursor|null, complete: boolean}`。complete 当且仅当 next_cursor=null；total 在同快照所有页一致，重复 item 身份/缺项/总数不符不得作为已加载完整。空分区返回 total=0/items=[]/complete=true；description 固定 total=1。页面逐项可展开，不强迫用户逐条点击才能确认。

| 分区 | SectionItem 的必需字段 |
| --- | --- |
| description | `{issue_id: UUID, title: string, description: string}`；NULL 原描述投影为空字符串 |
| comments | `{id: UUID, revision: Version, author: OriginActor, content: string, type: "comment"|"status_change"|"progress_update"|"system", parent_id: UUID|null, created_at: Instant, updated_at: Instant, attachment_ids: UUID[]}`；附件 ID 指向本快照 files 分区；保留完整回复链和原作者/时间；不带 source_task_id、执行日志或触发控制 |
| files | `{source_attachment_id: UUID, filename: string, content_type: string, size_bytes: Count, original_uploader: OriginActor, original_created_at: Instant, references: FileReference[], prepared: PreparedFile|null}`；每个 source_attachment_id 仅一项 |
| child_summaries | 复用现有 `CollaborationOrdinaryChildrenSchema.items` 的 `{id, identifier, title, can_open}` 形状；此共享预览的 can_open=false，不带详情/运行；不因此授予接收人子任务打开权 |

`FileReference`：`{kind: "issue"|"comment", id: UUID}`，每对唯一；comment 必须属于当前 issue 且在 comments 清单中，issue 只能为当前 issue。保留同文件多引用。

`PreparedFile`：`{state: "pending"|"prepared"|"blocked", failure_code: FileFailure|null, content_path: string|null}`。源预览 token 的 prepared=null；准备最终 token 对应已准备副本，prepared.state=prepared、failure_code=null，content_path 为下述受控同源路径。准备中逐项状态通过准备详情的 files 分页读取，不暴露原存储 URL、draft ID、加密 key 或对象 key。

`FileFailure`：`source_unavailable | source_unowned | file_too_large | length_mismatch | checksum_mismatch | source_changed | storage_unavailable`。表示当前文件准备障碍，不是原请求已拒绝证明；对无法安全披露的来源仅用 source_unavailable。

新增 `GET .../preparations/{preparationId}/files/{sourceAttachmentId}/content`：返回已准备且校验完成的副本字节，200（受支持的 Range 为 206），沿用既有安全 MIME/文件名、大小和范围处理；`Cache-Control: private, no-store`，不跳转原 URL。每次请求及实际送出字节前复核当前认证人=原准备人、来源/原任务内容权限、preparation 仍有效未取消/过期/消费且文件属于其 manifest。无权限/身份不符返回不泄露存在性的 404；未准备好为 409 preparation_not_ready；资料已 stale 为 409 preparation_stale。新 token 不是独立下载能力。客户端通过当前认证 API 取二进制并生成短期本地预览 URL，失权/关闭预览即撤销；不把原文件 URL 写入新正文。

最终确认 token 只能由 ready 准备产生，它在 materials 路由解析为同一已固定的全文/历史/文件映射，授权仍实时检查。所有材料页均来自一份一致快照；源 token 与最终 token 不可混合累计。旧内嵌文件链接在预览/协作读取投影中由已验证映射替换，不改原评论内容和署名。未登记外链不被抓取，不伪造可撤回能力。

## 4. 准备进度与写请求

准备详情 `GET .../preparations/{preparationId}` 返回：

| 字段 | 类型 / 约束 |
| --- | --- |
| protocol_version / actor_user_id / source_workspace_id / issue_id | 1 / UUID / UUID / UUID |
| preparation_id / preparation_revision / state | UUID / Version / PreparationState |
| expected_issue_revision / source_snapshot_token | Version / Token，固定原观察 |
| expires_at | Instant；consumed 不受未绑定对象的过期清理 |
| material_totals | MaterialTotals，固定清单；不能返回成功项数冒充全量 |
| prepared_files / blocked_files / pending_files | Count，三者和=files；未确定对象归 pending；ready 必须 prepared_files=files |
| prepared_bytes | Count，真实成功副本字节之和；不能据此推断某请求成功 |
| confirmed_snapshot_token | Token|null；仅 ready 非空，其他 state 为 null |
| active_operation_request_id | UUID|null；已认领未完成 advance 的原请求；与具体回执 GET 分开 |
| reason_code | `preparation_stale | preparation_expired | attachment_unavailable | preparation_cancelled | preparation_consumed` 或 null；过期为 stale+preparation_expired，不新增隐含 expired 状态 |

逐文件进度使用同一路由的 `GET .../preparations/{preparationId}/files?cursor=CURSOR`：envelope 为上述材料页身份加 `preparation_id`、`preparation_revision`、`total`、`items: FilesItem[]`、`next_cursor`、`complete`（不带 section/snapshot_token）。页链绑定 preparation revision，进度改变则 409 revision_conflict，重启这一清单；所有 FilesItem.prepared 非空。该路由仍有当前内容权限，不属于无内容恢复例外。0 文件为完整空页，不能省掉正文确认。

| 写请求 | 请求体（严格） |
| --- | --- |
| preparation_create | `{expected_issue_revision: Version, snapshot_token: Token}` |
| preparation_advance / preparation_cancel | `{expected_preparation_revision: Version}`；目标 preparation 在路径，不能传文件清单 |
| conversion_commit | `{protocol_version: 1, mode: Mode, expected_issue_revision: Version, preparation_id: UUID, expected_preparation_revision: Version, confirmed_snapshot_token: Token, share_scope: "whole_task", sharing_confirmed: true, handler_user_id: UUID, acceptance_fields?: AcceptancePatch}` |

所有写请求带 `Idempotency-Key: UUID`，每个操作使用独立 key。convert 禁止 acceptance_fields；accept_and_convert 必传该对象，可为空。`AcceptancePatch` 只允许 AcceptanceValues 的字段；除 expected_iteration_revision 外各字段可省略，省略按固定观察的默认值求值，null 仅允许 project/date/iteration，不允许 status/priority/labels。current_iteration_id 非空须带 Version，null/省略则不得带版本。准备创建和 advance/cancel 不额外要求 body protocol_version；由 URL 合同、Options 版本和回执版本识别。

未冻结载荷先执行唯一确定规范化：UUID 小写，集合 label_ids 去重排序（重复输入拒绝），日期严格校验；不 trim 正文（转换没有可写正文）。指纹保留字段省略与 null 的区别，服务器按规范 key 顺序编码。发送前持久化这份规范载荷，之后不再规范化或补最新默认值。mode/kind/目标 preparation 均参与冲突比较。

转换创建的 source-scoped drafts/附件须有持久 reservation 归属。通用 upload、discard、create/bind/deliver 以及 metadata/list/content/download/capability 路由均拒绝操作这些保留对象，唯一受控读取为上面的准备预览；只有转换 owner 能推进/取消/最终绑定。成功 consumed 后转为正常已交付协作附件，按既有协作权限读取，不再使用准备预览。每个 draft 只能归属一个准备且整体消费一次，不能跨准备复用消费权。

## 5. 四类成功、持久拒绝与恢复

`OperationIdentity = {protocol_version: 1, request_id: UUID, actor_user_id: UUID, source_workspace_id: UUID, issue_id: UUID}`。唯一键跨 Kind 为 actor/source/issue/request_id；下列附加身份必须与原冻结请求一致。

| Kind | 成功 outcome / code | 附加必需字段 |
| --- | --- | --- |
| preparation_create | `preparation_created` / `preparation_created` | `operation_kind`, `preparation_id: UUID`, `preparation_revision: Version`, `preparation_state: preparing|ready` |
| preparation_advance | `preparation_advanced` / `preparation_advanced` | `operation_kind`, `preparation_id: UUID`, `preparation_revision: Version`, `preparation_state: preparing|ready` |
| preparation_cancel | `preparation_cancelled` / `preparation_cancelled` | `operation_kind`, `preparation_id: UUID`, `preparation_revision: Version`, `preparation_state: cancelled` |
| conversion_commit | `converted` / `issue_converted` | `operation_kind`, `mode: Mode`, `preparation_id: UUID`, `event_id: UUID`, `event_seq: Version`, `issue_revision: Version`, `collaboration_revision: Version` |

所有成功均含 OperationIdentity。preparation_create 首次完成 POST 为 201，精确重放为 200；其他成功 POST 为 200；已完成结果 GET 一律 200。准备成功状态是该次操作完成时的历史事实，ready 不等于已经派发；当前进度另查。创建时资料元数据已不合法则持久拒绝，不创建 preparation；advance 确定文件失败则将准备置为 blocked，同时该原操作以 rejected / attachment_unavailable 落定，不以 preparation_advanced 宣称成功。临时存储故障仍为 incomplete，不伪装确定文件失败。

持久拒绝为 `OperationIdentity + {operation_kind: Kind, outcome: "rejected", code: RejectionCode, field_errors: FieldError[]}`。create 拒绝不得带 preparation_id；advance/cancel/commit 拒绝必须带原 preparation_id；commit 另带原 mode。拒绝不带成功版本/事件字段。field_errors 可为空，只返回字段路径和枚举错误，不包含用户内容、文件名、账号或目录名称，因此可随本人无内容回执恢复。

`RejectionCode`：`invalid_request | revision_conflict | preparation_stale | preparation_expired | preparation_not_ready | preparation_cancelled | preparation_consumed | preparation_operation_pending | attachment_unavailable | triage_review_required | conversion_state_unsupported | issue_already_collaboration | conversion_execution_pending | conversion_unavailable | recipient_unavailable | authorization_changed`。其中 authorization_changed 仅指已合法认领操作在后台恢复时当前授权失效；新请求未通过认证/来源权限检查不得预占 key 或返回此回执。

`FieldError = {field: "acceptance_fields.status"|"acceptance_fields.priority"|"acceptance_fields.project_id"|"acceptance_fields.label_ids"|"acceptance_fields.start_date"|"acceptance_fields.due_date"|"acceptance_fields.current_iteration_id"|"acceptance_fields.expected_iteration_revision"|"handler_user_id", code: "required"|"invalid"|"unavailable"|"revision_conflict"|"date_order"}`；按 field/code 去重，最多 20 项。默认映射为 code=invalid_request；主冲突可同时标出对应字段。服务端须先完整回滚业务 savepoint，再保存拒绝；只有成功提交拒绝记录后才返回这个 envelope。语法错误/未知字段等未认领的 400 是普通错误，不伪装已持久拒绝。

POST 持久拒绝 invalid_request 为 400，其余为 409；GET 已完成 rejected 为 200，与首次 POST 的 **body 完全一致**。`collaboration_unavailable`/`storage_unavailable` 的 503、认证/传输/数据库故障均不属于 RejectionCode，不解除未知操作。通用错误 `{protocol_version: 1, code: string}` 无 outcome/request 回执身份，绝不可当确定拒绝；HTTP 状态不能替代 envelope 分类。

| 恢复结果 | 严格字段 |
| --- | --- |
| 202 incomplete | OperationIdentity + `{code: "operation_incomplete", operation_kind: Kind}`；advance/cancel/commit 必带原 preparation_id，create 不带；不含 outcome/成功字段 |
| 404 absent | OperationIdentity + `{code: "operation_not_found"}`；不带 kind/preparation/outcome，未知身份不能伪造 |
| 409 identity/key conflict | 普通错误 code=`operation_identity_mismatch` 或 `idempotency_conflict`；不是成功、拒绝或 absent；保留原恢复记录 |

本人结果查询使用原 UUID 和原来源 header，当前账号认证仍必需，来源失权/任务删除不阻止无内容原回执；其他 actor 的记录与不存在一致返回上述 not-found。专用 by-request 只能恢复 create，专用 preparation operations 只能恢复目标一致的 advance/cancel；目标/kind 不符为 identity mismatch。缺字段、错身份、错 kind、未知 outcome/code 和普通代理 404 均保持未知，不能换 key。

202 只允许继续查询/关闭；404 仅显式以冻结原 key/载荷继续，不能编辑成新意图。create/cancel/commit 不独立持久化一个无人结束的 incomplete；advance 的崩溃恢复只完成已认领固定批次，由服务端持久租约 owner 负责，不由 GET 触发，不自动执行下一批或 commit。完整租约、清理与锁序不变量见主协议。

## 6. W1/W2 对照验证要求（未执行）

- 共享 DTO fixture 覆盖所有读响应/四 kind 成功及拒绝、202、404；缺字段/未知字段/未知枚举/不匹配身份必须失败关闭。
- Version 验证 `9007199254740993` 与 int64 最大值无损往返；0、负数、前导零、指数、JSON number、溢出拒绝。普通 API 保持原合同。
- 0/1/32/33/多批资料分页必须完整；prepared-files 分页 revision 变化不能混页；材料 token 变化不能沿用旧勾选。
- 同 key 跨 kind/准备/载荷冲突；历史成功回执与实时进度不同不能改变原结果判断；POST/GET rejected body 相同。
- source-scoped recipient 搜索、接纳默认值变化、旧服务器缺 capability、不允许 raw draft/URL 旁路；二进制预览与账号/来源撤权均在真实服务和 Web/Electron 验证。

本文只是输入/输出协议补齐，没有运行产品测试，也不宣称真实权限、存储、迁移、通知或平台验收通过。
