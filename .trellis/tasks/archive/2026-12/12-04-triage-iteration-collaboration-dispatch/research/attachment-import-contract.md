# 整单共享的附件准备与转换合同

> 2026-12-04 最终复核说明：本文保留源码调查和当时建议。D1/D2、首期终态执行历史支持、请求唯一范围、kind 与 wire 字段，以任务当前 `prd.md`、`design.md`、`api-contract.md` 和 `api-wire-contract.md` 为准；旧建议不构成未决需求或实施指令。

2026-12-04；D1 整单历史共享、D2 本次派发人负责验收已确认。仅规划，不实施、不运行测试。
本文件的接口、准备记录和来源映射均是**建议新增能力**，不是现有可直接调用的转换 API。

## 现有能力及限制

- 普通附件在 `attachment`，保存 URL、原上传者、issue/comment 关系；协作附件使用独立密文存储与引用表。
- 现有协作上限是每文件 100 MiB、每 draft 32 个、每次选定/绑定列表 32 个；不是每个协作任务只能有 32 个。
- 任一 draft 有文件被交付即视为整个 draft 已消费；不能分两次消费同一 draft 的剩余文件。
- `UploadAttachmentDraft` 可按来源空间授权准备文件；传普通 issue 为 intended issue 会走协作访问检查而失败。
- 人类 draft 行可作为“本次派发人导入”身份；旧 Agent 原上传者必须另存来源，不能填成虚构协作 run/attempt。
- 普通上传 API 的转换准备授权、来源映射、整单清单确认与批次统一提交均尚不存在，需要新增 owner。
- 现有原请求回执的身份/负载哈希/未知结果恢复思想可复用；创建回执固定 kind=create，不能冒充转换回执。

## 建议记录结构

名称为设计建议，最终迁移名由实施时分配；不加外键或级联，新增唯一索引各自单语句 CONCURRENTLY。

| 记录 | 核心字段与约束 |
| --- | --- |
| `collaboration_conversion_preparation` | id、issue_id、source_workspace_id、actor_user_id、request_id、input_hash、snapshot_version/digest、manifest_count/bytes、state、expires_at；创建请求唯一 actor+source+issue+request（跨 kind）；准备归属固定 |
| `collaboration_conversion_attachment` | preparation_id、source_attachment_id、source_comment_id、source_metadata_digest、source_object_version(可空)、original_uploader_type/id、original_created_at/name、draft_id、upload_request_id、target_attachment_id、prepared_sha256、state/error；唯一 preparation+source_attachment |
| 准备对象尝试记录 | item_id、attempt_id、private_storage_key、lease/状态；在上传前持久化，便于崩溃回收，不能仅用内存 cleanup 标志 |
| 转换 operation | 原 issue scope、actor、request_id、input_hash、preparation_id、confirmed_digest、结果/错误码、completed_at；kind=conversion_commit；另有 preparation_create/advance/cancel，四者跨 kind 共用唯一范围，不复用既有 create 解码器 |

映射在成功后持久保留，转换后的文件 DTO增加“从旧任务导入”的来源摘要。
目标附件 `uploader_user_id` 表示实际导入人；原 member/agent/system 上传事实来自来源映射，界面必须区分。
原文件 created_at 不冒充新密文上传时间；分别保存原时间、准备时间、正式共享时间。
加密 key、内部对象 key、原存储 URL不进客户端 DTO；摘要用于确认时可只返回整体 snapshot token。

## 1. 建立完整清单

新增 prepare 请求仅接受原任务 ID、预期版本和请求身份，服务器自行枚举所有任务正文/评论关联的附件。
同一附件被正文与评论重复引用时只复制一次，单独保留所有关联；不使用前端前 32 项作为完整清单。
枚举使用稳定 ID 游标和一致性快照，最终保存总数、总字节及完整有序 ID/元数据摘要，不能拿分页首屏当全部。
纯聊天/运行日志文件、无关 source-context 内容不自动纳入；如果历史正文引用的本任务文件未被通用查询覆盖，
必须按归属验证补入，无法证明归属则明确阻塞，不抓取该链接或悄悄忽略。
记录正文/评论身份与 revision、文件清单、已确认的子任务摘要版本；只有完整快照才允许进入 ready。

## 2. 分批准备密文副本

服务器将 N 项分成 `ceil(N/32)` 个来源空间 draft，每 draft 至多 32 项；每个文件有稳定 upload_request_id。
每轮 prepare-next 请求处理有限文件/字节/时间，返回进度和重试项；客户端可续传，GET只读取状态。
准备过程中重新验证当前人类账号、来源成员权限、任务仍可转换；接收人此时没有 draft 内容权限。
复用现有 secretbox、摘要、私有命名空间、上传单项去重与失败判定；新增导入入口从文件清单读取字节，
不是让客户端重新上传全部文件，也不是把原 URL传给通用 HTTP客户端。
每项准备失败记录明确原因，整单仍未 ready；重试只补失败/未知项，不重新复制成功项。
大于 32 项必须正常遍历所有批次；超单文件上限、容量预算或存储不可读时明确阻塞，绝不能截断后宣称整单成功。
若需要总量预算，必须在 prepare 开始前返回实际总量和阻塞原因，不用隐式 LIMIT改变共享范围。

## 3. 受控读取来源

服务器先从所属 workspace+issue 的附件行取得 URL；拒绝客户端指定任意文件路径、对象 key或下载 URL。
新增严格的“受控附件 URL→对象 key”校验：允许本部署 uploads 路径、配置的 CDN/bucket/endpoint 与明确保留的历史形式。
不能把现有 `KeyFromURL` 当安全校验：Local 和 S3 都有取最后一段的宽松 fallback，未知域名可能误指同名本地对象。
校验 URL authority、完整规范化路径和已归属对象后，唯一读取通道是已配置 `Storage.GetReader(key)`；
Local 限 uploadDir，S3固定当前 bucket；禁止 HTTP GET 任意地址、跟随重定向、抓取 Markdown外链或借用用户 cookie。
读出按已声明长度与 100 MiB上限双重限流、关闭 reader、计算 SHA-256；长度不符/超限/缺失均阻塞该项。
有对象版本信息则记录版本；没有时确认的是已准备副本的真实摘要与预览，不能只靠数据库大小声称旧存储字节未变。

## 4. 确认准备快照

所有文件 ready 后返回整单资料范围、N 个文件/总字节、来源作者摘要及 ready snapshot token；预览读取已准备副本。
用户确认提交包括 preparation_id、confirmed_digest、目标处理人、接纳字段和转换请求身份，不能传任意 target附件列表。
内容或关系变化使快照 stale：重新枚举、补准备并明确重新确认；新版本快照必须用新的转换请求身份。
可以复用相同来源身份/摘要的已准备副本，但复用归属需服务器验证，不让多个准备记录共同消费同一 draft。
UI把“准备资料”和“确认派发”分开；确认前无接纳、协作参与关系、通知或 Agent启动。

## 5. 单事务完成转换

按主设计锁顺序取得账号/来源成员/工作空间/迭代/issue/准备/附件等必要锁；禁止在事务中读取或上传存储对象。
重新验证原任务、全部评论版本与附件清单/元数据摘要、接收人、准入、执行隔离及 preparation仍 ready未消费。
附件新增/删除/链接变化的 writer必须与最终检查共享 issue fence；仅“查询后立即提交”不能防止漏掉并发新增。
以 draft为单位有序锁定与绑定，每次至多 32 项，**所有 draft在同一个最终事务中绑定**；每 draft一次整体消费。
现有绑定 helper的校验和 issue引用可复用；新增转换 owner证明这些 source-scoped drafts只属于该准备与原 issue。
随后写旧 comment→新文件引用、来源映射、协作发起人/处理人、参与者/session、必要接纳、单次事件/通知及原请求结果。
核对绑定总数=清单总数，无剩余未准备/未绑定项；任一失败回滚整个事务，原任务和分拣状态保持不变。
任务 ID、编号、迭代承诺、原评论内容/作者/时间不改；内嵌旧文件链接用确定映射投影到协作受保护读取。

## 6. GET恢复与对象生命周期

新增准备 GET返回逐批进度；源资料列表/预览仍需当前来源权限。准备成功不等于已转换。
新增转换结果 GET按原 actor+source+issue+request 返回无正文/文件的不可变结果，沿用当前账号认证，允许失去来源权限后查自身结果。
丢响应后先查原结果；未查到/未完成不是拒绝，不允许换新 key盲目重复转换。确定拒绝后才改意图重试。
成功后 draft已消费，不能重新上传/重绑；权限变化仍使用现有协作附件读取凭证与逐次检查。
取消/过期准备仅回收该准备自有、未绑定、无未知提交的对象；使用持久尝试记录，事务提交后再删对象，可失败重试。
保留原普通附件和来源记录，不让源文件删除破坏已共享副本；原公开 URL和已下载字节不能宣称可撤回。

## 关键证据（9 个）与待验证项

1. `server/pkg/db/queries/attachment.sql:1,28,57,68`：原归属/作者与正文、评论文件枚举差异。
2. `server/internal/service/collaboration_attachments.go:29,77,115,247,277,467,582`：100 MiB/32、上传、加密、普通 issue不能作上传上下文、作者约束与绑定。
3. `server/pkg/db/queries/collaboration_attachments.sql:12,58,71,82`：单项去重、整 draft消费、交付与引用。
4. `server/migrations/868_collaboration_runtime_output.up.sql:1`：人类 draft/真实 Agent run两种来源形状。
5. `server/internal/storage/storage.go:9`：配置对象存储接口，不提供任意 URL读取合同。
6. `server/internal/storage/local.go:76,95`：宽松 key提取与目录边界；新增导入不能只依赖提取。
7. `server/internal/storage/s3.go:211,259`：宽松 fallback与固定 bucket读取。
8. `server/internal/service/collaboration_creation_result.go:18,108,132`：无内容原结果与 kind=create专属校验。
9. `server/internal/service/collaboration_attachment_access.go:20,44`：当前读取身份/版本与撤权检查。

后续必须验证 0/1/32/33/多批文件、同一文件多引用、旧 Agent来源、陌生域名同名 key、存储缺失/超限、
并发新增/删除/改内容、双击/丢响应、任意批绑定失败回滚、准备过期清理与未知提交、Web/Electron内嵌文件及撤权。
