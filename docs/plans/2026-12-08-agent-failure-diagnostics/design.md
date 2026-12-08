# 技术设计：统一失败诊断

状态：实现依据；与代码的最小调整见 progress.md，验证与剩余边界见 verification.md。范围与验收见 [PRD](./prd.md)，现有代码位置见 [E01–E24](./evidence.md)。新增文件名为建议归属，研发时按实际依赖微调，不扩大行为范围。

## 1. 方案与取舍

采用 **适配器提供证据、daemon 归一化、任务行保存一次、服务端授权投影、共享组件展示** 的链路。

未选方案：

| 方案 | 优点 | 未选原因 |
| --- | --- | --- |
| 只改桌面英文提示 | 改动小 | 上游泛化消息没有真实原因，客户端无法还原默认模型 |
| 在 error 字符串中拼接全部诊断 | 旧客户端直接显示 | error 被恢复 SQL 和分类器扫描，新增文字可能改变调度；难以本地化与授权分级（E07） |
| 所有工具先执行一次模型探测 | 可提前发现部分配置错误 | 正常路径变慢、工具能力不一致、缓存不等于实际账号环境；探测失败不能证明不可用（E20） |
| 将完整诊断复制到 inbox/chat/WS | 读取简单 | 重复存储、权限撤销难处理，违背 workspace 广播边界（E10/E11/E15） |
| 独立失败快照 + 安全摘要 + 按需详情 | 证据、权限和兼容均有明确边界 | 增加一次按需读取及有限的授权组合工作；本设计选择此方案 |

不新增 npm/Go 外部依赖。新增一列 nullable JSONB，不新增索引或外键。协议、schema、组件各有单一归属。

## 2. 数据流

```mermaid
flowchart LR
  A[Claude / Codex / OpenCode] --> B[工具专属证据提取]
  G[其他适配器] --> C[通用基础诊断]
  B --> C
  C --> D[daemon 脱敏与有界归一化]
  D --> E[现有 fail 上报 + 可选诊断]
  E --> F[终态事务内保存快照]
  F --> H[授权列表摘要]
  F --> I[授权诊断详情 API]
  H --> J[共享 FailureSummary]
  I --> K[共享 FailureDetails]
  W[现有 WS 失效通知] --> J
```

机器控制链仍为原有 `error → failure_reason → retry/resume`。诊断旁路不得写回该链，不新增自动重试或隐式执行。adapter 的结构化证据可产生更准确的**展示原因**，但本期不顺便修订控制分类器。

## 3. 协议 v1

### 3.1 归属

- 新增 `server/pkg/protocol/failure_diagnostic.go`：纯 DTO，不导入 handler/service/agent。
- `server/pkg/taskfailure/diagnostic.go`：原因词汇校验、证据映射和安全归一化；原 `Classify` 行为不变。
- `agent.Result` 增加可选诊断证据/对象；`daemon.TaskResult` 和 fail client 透传归一化结果。
- TS 类型与纯解析放 `packages/core/task-failure/`，由公共 export 导出；不混入现有面向 UI 卡顿的 `core/diagnostics`。

### 3.2 完整对象

以下是形状示例，模型来自失败当次的已观察证据，不是当前配置：

```json
{
  "version": 1,
  "reason": "agent_error.missing_config",
  "detail_code": "provider_not_configured",
  "stage": "model_resolution",
  "evidence_source": "configuration_probe",
  "runtime_tool": "opencode",
  "runtime_version": "1.19.5",
  "configured_model": null,
  "resolved_model": "anthropic/claude-opus-5-5",
  "model_source": "runtime_default",
  "model_provider": "anthropic",
  "upstream_code": null,
  "http_status": null,
  "upstream_request_id": null,
  "raw_message": "Unexpected server error. Check server logs for details.",
  "probe": { "status": "confirmed", "finding": "provider_not_found" }
}
```

| 字段 | 合同 |
| --- | --- |
| version | 必填整数 1；未知版本不作 v1 解析，不导致宿主对象失败 |
| reason | 展示原因，复用 canonical reason 字符串词汇；未知值显示通用原因；绝不覆盖 `failure_reason` |
| detail_code | 可选的有限子原因，如 provider_not_configured / model_not_available / authentication_required / access_denied；用于更具体的文案 |
| stage | prepare / launch / initialize / model_resolution / inference / transport / unknown；只有明确事件证据才能给具体阶段 |
| evidence_source | structured_error / known_error_text / configuration_probe / fallback；不用虚构置信度百分比 |
| runtime_tool / runtime_version | 来自执行器实际命令/握手；缺少版本时 null，不为此额外启动进程 |
| configured_model | 启动时实际传入的模型，未指定为 null |
| resolved_model / model_provider | 当次握手、错误事件或已验证会话证据；不可由 token usage、多模型汇总或当前 agent 配置推断 |
| model_source | explicit / runtime_default / unknown；显式配置与实际模型可以不同，详情并列展示 |
| upstream_code / http_status / upstream_request_id | 可选白名单元信息；不保留任意 headers、URL 查询串或响应 body |
| raw_message | 脱敏后的本次错误，含合法 UTF-8，不含 NUL；最大 4096 字节，截断有标记 |
| probe | not_run / confirmed / inconclusive / timeout / unsupported；finding 仅有限代码，不包含会话导出或配置原文 |

短字段上限 256 字节；runtime_tool 上限 64 字节；stage/detail/probe 枚举按白名单。整个归一化对象最多 16 KiB。所有字符串字段（包括模型、上游代码和请求 ID）先脱敏，再按 UTF-8 边界截断；超限/非法可选字段丢弃并记录内容无关计数。诊断损坏不阻止合法终态写入。

`task_id`、`runtime_id`、agent_id、状态、失败时间由服务端基于任务行填充到响应封套，不信任 daemon 复制这些归属字段。原始完整会话/配置不进入对象。

### 3.3 机器原因与展示原因

`failure_reason` 仍是当前调度/恢复/指标使用的原因；`diagnostic.reason` 是有证据的解释。举例：原文 `Provider not found: anthropic` 现有控制分类为 unknown，新展示可为 missing_config。两者允许不同，诊断详情显示二者；自动重试和会话选择只读旧字段。

优先级：已确认结构化证据 > 已确认的同执行环境诊断 > 受测试约束的明确错误文本 > 原有 reason 的基础提示 > unknown。不同来源冲突时保留原始错误和已知上下文，原因回退 unknown，不任选一个更具体的原因。普通工具调用失败被模型恢复，不产生终态诊断。

基础降级不能升级证据：旧 `Classify` 将裸 HTTP 404 归为模型不可用，因此只有旧 reason、没有模型专属证据时，新解释保持通用未知，原分类只在详情列出。基础文案不得断言具体账号、提供商或模型原因；明确语义的原错误仍可作为 known_error_text 证据。这一限制同样适用于其他 adapter 的通用路径。

### 3.4 摘要投影

`FailureDiagnosticSummary` 只包含 `version/reason/detail_code/evidence_source`。不含模型、运行时路径、原始错误或上游任意文字。新可选顶层字段 `failure_diagnostic_summary` 可放到经过授权的 AgentTask、ChatMessage、InboxItem 响应；`InboxItem.details` 的字符串映射合同保持不变。

摘要由持久化快照生成，不由当前配置生成；批量页面按 task_id 批量读取/关联，禁止每行一次数据库查询。无快照时字段缺省。通用 workspace `task:failed` 不加入完整诊断或新摘要，仅沿用已有 task ID/状态失效机制；个人 inbox/chat 推送只复用已授权的内容无关摘要。

## 4. 采集设计

### 4.1 通用基础路径

daemon 在已确认失败路径补齐 runtime_tool、启动模型、已知阶段和已有原因。没有专属解析的工具也产生最小诊断；业务结果成功、取消、结果未确认、恢复后的工具错误不生成失败快照。不得把所有 API 404、5xx 或 `server error` 映射为模型不可用。

CLI `completed` 不等于创建任务成功。现有 quick-create 完成核对若找不到 issue，会生成 `quick_create_failed`（E09/E10）；其运行诊断可以是 null，但通知仍按业务失败展示原 body。共享组件由调用入口传入结果语义，不能只以 task.status=completed 隐藏通知。当前版本不为这类业务失败伪造模型故障快照。

启动之前失败没有 `agent.Result` 的路径也要支持最小诊断，例如 executable 缺失。保留已有知识拒绝、取消和恢复分支的优先级，不用通用错误层吞掉专属语义。

### 4.2 Claude Code

- 从现有 result 的 is_error、terminal_reason、subtype、结果文字提取终态证据（E03）。仅对已验证事件形状做映射。
- 现有 prompt_too_long、stderr 合并与会话恢复判断不变；诊断使用旁路副本。
- 模型从当次已观察 model 字段取得；模型只出现在费用统计时不当作失败模型。
- 认证、权限、额度、模型错误分别覆盖；没有明确认证信号时不能提示“登录失效”。

### 4.3 Codex

- 接入现有 initialize、thread/turn 启动、终态 turn.error、非重试 error 通知（E04）。
- 保留版本实际提供的结构化错误字段，未知字段忽略；终态失败信息优于早先的非终态错误。
- `willRetry=true` 只表示运行工具内重试，不能形成终态诊断或覆盖最后一次失败。
- 遵守现有 PrivateInput、KnowledgeOutput、超时/握手清理和 session recovery 规则；结构化诊断同样在私有输出边界净化（E15）。
- 首期不再启动第二个 Codex 会话做诊断。

### 4.4 OpenCode

优先提取 error.name 与允许的 data 字段；现有 message 字符串继续作为原始错误。可映射明确的 ProviderModelNotFound、认证/权限拒绝；不得假设每个版本都会提供这些字段。

针对泛化失败且零工具执行的情况，允许一次补充诊断：

1. 仅在已确认失败、正常非私有知识执行、进程已回收、尚未取消、具备同环境命令能力时进入。
2. 复用当次可执行文件、launch prefix、子进程环境、cwd/PWD、权限/知识启动门禁；不能采用管理服务机器的模型目录。不得通过 shell 拼接 session/model 等外部值。
3. 如无可靠实际模型且存在 session ID，调用已支持版本的 `export <session-id>`，只在内存提取能够绑定**本次执行输入**的消息 provider/model。session ID、最近一条消息、时间戳单独使用都不构成可靠绑定。可用明确 turn/message ID；首期若 CLI 未暴露该关联，只允许新建会话、非 resume、唯一匹配本次输入的用户消息且身份吻合的情况。输入比对仅内存进行，不持久化 prompt/hash。恢复或共享会话无法唯一关联时不推断实际模型。禁止读取私有 SQLite或任意历史会话；输出最多 256 KiB，超限立即停止并降级。
4. 已确定 provider/model 后，在相同环境做只读模型/提供商检查。只读目录不存在不等于不可用；需要明确的 provider-not-found/model-not-found 证据，或经验证为完整且适用当前账号的目录。无法证明时只记录“未能确认”。
5. 总预算 5 秒，最多两个串行子进程；完整输出内存限额各 256 KiB。命令工作预算最多 4 秒，为既有生命周期终止/回收保留 1 秒。到时取消，不启动下一条探测；无法确认回收时标记 inconclusive、记录内容无关故障并交回既有进程监管，不能继续探测或宣称已清理。未能按合同回收的实现不能通过该 fixture 的发布门槛。
6. 不自动登录、不刷新凭证、不调用推理、不写配置、不重放任务。插件初始化可能有工具自身的缓存行为，因此称为“无推理的配置诊断”，不承诺 CLI 内部绝对无缓存写入。
7. 任何超时、解析失败、不支持的版本、环境不匹配，都保留原始失败并标记 probe 状态。禁止补充诊断失败替换真正失败原因。

本机 1.19.5 已观察到 export 的所需字段（见 evidence）。研发需用受控 fixture 验证最低支持形状和缺字段降级，不把当前机器观察当作所有版本的承诺。现有 `discoverOpenCodeModels` 把超时压成空目录，不能直接作为不可用的判定器；可复用解析器，新增证据明确的探测结果类型（E20）。

## 5. 上报与持久化

### 写入

- `/api/daemon/tasks/{taskId}/fail` 增加可选 `failure_diagnostic`。旧字段和原始控制值保持不变。
- 边界使用 RawMessage/独立校验接收可选对象；坏诊断降级为无诊断，而不是使合法 fail 请求反复失败。请求整体仍受既有/明确请求体限制；非法 JSON 仍返回 400。
- 任务表新增 `failure_diagnostic JSONB NULL`，用单独 up/down migration；不用 `result` 存错误，也不挪用 claim context。
- 与 FailAgentTask 的终态更新同一事务持久化。第一次成功提交的终态决定快照；重复 callback 不覆盖，迟到 failure 不给已完成/取消的任务补写诊断。重试子执行有自己的快照。
- sqlc 生成模型上的字段配置 `json:"-"`，避免通用队列序列化意外发送。运行 `make sqlc` 后审阅全部 SQL 返回形状变化。
- 不复制完整 JSON 到 chat/inbox，不做历史回填；这两类对象保留 task_id 引用（E09/E10）。

### 私有内容

daemon 在跨进程前脱敏，服务端再次处理；私有知识内容的限制严于凭证脱敏。服务端根据任务行的知识标记决定净化，不能相信输入声称“普通任务”。私有任务不做会话导出探测，不保留 raw_message/上游自由文本，只允许当前策略明确允许的固定原因代码；不因增添诊断泄露模型、路径或来源信息。

## 6. 授权读取与现有入口补齐

拟新增 `GET /api/tasks/{taskId}/failure-diagnostic`（普通人类账号入口）。封套：

```json
{
  "task_id": "<id>",
  "status": "failed",
  "failure_reason": "agent_error.unknown",
  "completed_at": "<server timestamp>",
  "diagnostic": { "version": 1, "reason": "agent_error.missing_config" },
  "task": "<authorized AgentTaskResponse for existing transcript component>"
}
```

上例 `task` 为示意占位，真实值为经现有字段约束的任务对象。它解决快速创建只有 task_id、TranscriptButton 需要完整任务的缺口，禁止前端拼造 AgentTask（E17）。task 里的现有知识敏感字段仍遵守屏蔽；不得直接序列化 db 行。

### 当前来源授权矩阵

所有分支先验证人类身份、当前工作空间成员关系及 task 所属工作空间；不信任请求中额外提供的来源 ID。

| 来源 | 额外检查 |
| --- | --- |
| 聊天 | 复用 public-chat session gate：session owner、当前智能体可访问性和聊天可见性 |
| issue 执行 | 复用当前 issue loader/可见性，再检查当前私有智能体访问权限 |
| 无 issue 的快速创建 | 读取持久化 quick-create 来源并检查当前智能体访问；若带 source_context，重新验证其原来源可读性；不新增 requester-only 阅读限制，重试写权限仍独立检查 |
| 自动化执行 | 检查当前自动化读取权限、当前智能体访问；存在关联 issue 时叠加 issue gate |
| 删除/归属不明/不受支持来源 | 不提供详情；不得退回 workspace-only |

创建明确的 task-read helper，供新诊断接口及其使用的任务消息接口共用。复用的是现有授权谓词，不能直接照搬会吞掉依赖错误的 HTTP helper：例如现有 public-chat gate 把查询错误统一作 404，新 reader 必须区分 ErrNoRows、实际拒绝与数据库故障，并有故障注入测试。现有 `ListTaskMessagesByUser` 的 workspace-only 检查需要在本入口接入前收紧；这是同一读取边界的前置修复，须验证现有合法聊天/issue/快速创建/自动化历史仍可访问。列表摘要不得比所属页面授权更宽；只有明确属于当前读者的摘要才投影。

HTTP：非法 UUID 为 400；无/跨工作空间/隐藏来源为 404；已知资源的现有私有智能体或聊天 gate 按既有 403 合同；查询故障为 5xx。已授权旧任务或非失败任务返回 200、diagnostic=null。旧服务端 404 只能降级显示已获授权页面原有数据，不能绕到更宽的其他接口找详情。

## 7. 前端共享设计

### Core

- 新增 `task-failure/types.ts / schema.ts / queries.ts / presentation.ts`：解析未知响应、Query key、基础投影、复制文本的纯数据构造。
- Query key 包含服务器/账号隔离上下文、wsId、taskId；接入现有账号与工作空间切换清理。详情按需请求，列表使用摘要；同一任务多个组件共享 Query。
- optional diagnostic 解析错误只丢诊断，不丢宿主任务/消息；未知版本不按 v1 猜读。服务端未知 reason 的细节可复制，正文通用降级。
- 权限拒绝后移除该任务诊断缓存；身份/工作空间变化、登出和已有权限失效事件清理，不能长期缓存敏感详情。没有及时撤权事件时仍以每次重新打开的服务端检查为准。

### Views

新增 `common/task-failure/` 的 FailureSummary、FailureDetails 和统一文案映射，业务布局使用 compact/inline/details 三种形式。纯规则在 core；i18n 与组件在 views；ui 包不导入 core。

接入：inbox 页面/摘要、聊天 FailureBubble、执行记录、智能体活动、现有 AgentTranscriptDialog。共享文案放现有 common namespace 的 task_failure 分支，中英文齐全；旧的内部映射迁移为同一来源，不保留重复规则。

- “打开智能体详情”：使用 useAgentPermissions + NavigationAdapter + agentDetail；本期不增加 focus=model 路由承诺。
- “查看执行记录”：用新授权封套的 task 调用已有 transcript；修复读取失败变空 timeline 的分支。记录为空、拒绝访问、资源不存在、网络失败分别展示。
- “复制诊断信息”：复制当前获授权、已脱敏、有限长的固定字段，不复制原始 API 响应。无权限/加载失败时不能复制旧缓存。
- “本机 daemon 日志”：不属于本期新增必需按钮；只有将来验证运行时与本机身份一致且有平台入口时才能展示。远端只给执行 ID、失败时间和执行电脑指引（E18）。
- 诊断动作不直接重试任务；已有重试操作沿用原条件。quick_create_unconfirmed、取消、retry_pending 不套失败组件。quick_create_failed 即使关联 task 已 completed、diagnostic=null，仍展示业务失败 body 与原恢复入口。

## 8. 兼容矩阵

| 组合 | 行为 |
| --- | --- |
| 新 daemon → 旧 server | 旧 JSON decoder 忽略新增字段，旧 error/reason 完成原终态；保留失败上报成功 |
| 旧 daemon → 新 server | 接受缺失诊断，基于既有 reason/error 生成最小展示或返回 null；不推测旧模型 |
| 新 server → 旧 Desktop/Web | 原字段不变，新增 optional 摘要被忽略 |
| 新 Desktop → 旧 server | 缺摘要/新 endpoint 404 时，展示原页面已有数据；无新增权限绕行 |
| 新 client → 未知诊断版本 | 显示通用原因和既有安全字段；不丢消息、不运行未知 action |
| 旧失败记录 | diagnostic=null；不从当前 agent 配置补写历史 |

对实际兼容版本做合同测试；若发现某旧 server 严格拒绝新增字段，必须在其 capability 合同上协商发送，而不是先失败再盲目重复终态写入。本期不引入广泛兼容层。

## 9. 发布、回滚与观察

发布顺序：添加列和服务端读写兼容 → 客户端共享展示 → daemon 三工具诊断。所有消费者先支持可选字段；单独更新任何一层仍可使用旧流程。

若 OpenCode 探测造成延迟或不兼容，回退该工具的探测功能/版本，保留事件解析和基础提示。异常时回滚代码仍保留 nullable 列；生产回滚不立即执行删列 down migration，避免丢失已保存快照。恢复旧 `error`/reason 逻辑不需要数据回填。

可新增有限标签的计数：runtime_tool、diagnostic reason、evidence_source、probe status、schema reject 原因；持续时间用直方图。禁止 task_id、模型 ID、原始错误、路径作为指标标签。原有 failure_reason 指标语义保持不变。

## 10. 主要风险与研发门槛

| 风险 | 约束/验证 |
| --- | --- |
| 诊断影响重试或恢复 | 不改旧控制字段；同 fixture 开关诊断时终态/重试/会话指针一致 |
| 新详情暴露私聊/私有知识 | 先实现来源 gate；真实 HTTP 权限矩阵与 WS 投影测试 |
| 默认模型或插件解析不稳定 | 只认当次证据；同环境 export 能力门槛、容量上限与未知降级 |
| 诊断拖住终态 | 成功路径零探测；失败预算 5 秒、进程回收与取消回归 |
| schema 漂移导致空列表 | 诊断独立解析；缺失/null/畸形/未知版本矩阵 |
| 新授权影响旧合法读者 | 先枚举所有既有入口，在同一 helper 改动中覆盖正反例 |
| 脱敏不等于私有内容安全 | 沿用 PrivateInput/知识内容策略；固定代码之外不恢复私有文本 |

D01 必须冻结协议与事件 fixtures，D03 必须通过授权矩阵，才能交付对用户可见的完整诊断。具体最低 CLI 版本由 D05–D07 的合成协议/已安装版本验证确定并记录，不凭版本号猜支持能力。
