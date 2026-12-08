# 研发任务与验证计划

状态：D01–D10、D12已落地，D11合成验收通过；逐项证据及验证边界见 [verification.md](./verification.md)。只创建文档任务，不创建 Trellis/外部工单。设计基线见 [design.md](./design.md)，验收基线见 [prd.md](./prd.md)，既有代码位置见 [evidence.md](./evidence.md)。

## 1. 执行顺序与责任

每个任务完成后交付小范围 diff、对应测试证据和已知限制。协议、生成 SQL、共享 schema 与文案目录指定单一负责人，避免并行修改冲突。建议角色是研发分工，不指定实际人员或强制创建多个 agent。

```mermaid
flowchart TD
  D01[协议与 fixture 冻结] --> D02[快照写入与兼容]
  D02 --> D03[授权读取与摘要]
  D01 --> D04[daemon 通用接入]
  D04 --> D05[Claude Code]
  D04 --> D06[Codex]
  D04 --> D07[OpenCode]
  D01 --> D08[Core 类型与 Query]
  D08 --> D09[共享诊断组件]
  D03 --> D10[业务入口集成]
  D09 --> D10
  D02 --> D11[端到端与回归]
  D05 --> D11
  D06 --> D11
  D07 --> D11
  D10 --> D11
  D11 --> D12[发布与文档]
```

三条可并行方向：后端 D02→D03；运行工具 D04→D05/D06/D07；前端 D08→D09。D10 等待真实读取合同，D11 必须验证三层联通。D05–D07 只分别修改自身 adapter 与专属测试；公共 Result/daemon 参数由 D04 负责，避免分别扩展同一合同。

## 2. 工作分解

### D01 — 固定协议、来源权限与基准 fixtures

- **优先级/负责方向**：P0，协议负责人；独立后端/客户端复核。
- **依赖**：无。
- **交付**：v1 DTO/TS 示例、字段边界、reason/detail 映射矩阵、来源权限表、三个工具的脱敏事件 fixture；确认新旧 fail 请求兼容。
- **涉及**：拟新增 `server/pkg/protocol/failure_diagnostic.go` 与相邻测试；`server/pkg/taskfailure/diagnostic.go`；研发中为各 adapter 建立 task-owned fake CLI fixture。
- **研发动作**：确认 raw_message 与控制 error 分离；定义 summary 的无内容字段；确认 OpenCode export 的最小有效形状；明确未知版本/字段的降级与尺寸上限。
- **验收**：逐字段上限有测试；非法 version、NUL、超限、冲突证据有确定结果；仅有旧 HTTP 404 分类不能显示确定模型故障；所有权限场景有正反例清单；不改已有 Classify 输出。
- **关联 AC**：AC01、AC02、AC09–AC11、AC16。
- **退出门槛**：两端接口冻结后才并行开发；fixture 仅合成内容，不保存用户会话/凭证。

### D02 — 终态诊断快照持久化

- **优先级/负责方向**：P0，后端存储；生成 SQL 单一负责人。
- **依赖**：D01。
- **涉及**：`server/migrations/` 新 up/down；`server/pkg/db/queries/agent.sql`；`server/sqlc.yaml`；sqlc 生成文件；`server/internal/handler/daemon.go`；`server/internal/service/task.go`。
- **研发动作**：添加 nullable JSONB；fail 请求独立解析可选对象；在原终态事务内写入；加入生成字段的 `json:"-"`；必要的 service 参数改动限制在失败合同，使用小范围参数对象收拢新增可选诊断，避免一般性重构。
- **验收**：原失败信息和快照同时提交/回滚；重复 callback 不覆盖；已完成/取消任务不被补写；重试子执行不继承父执行诊断；坏可选诊断不阻断 fail；私有知识快照被服务端净化。
- **测试**：扩展 `task_failure_diagnostic_test.go`、`task_finalize_failure_test.go`、handler fail 合同及 migration 回滚测试；比较诊断启用前后 retry/session SQL 结果。
- **关联 AC**：AC05、AC06、AC10、AC11、AC16。
- **回滚点**：回滚代码保留 nullable 列，不删除已存快照。

### D03 — 当前来源授权、诊断读取和安全摘要

- **优先级/负责方向**：P0，后端 API/权限。
- **依赖**：D02。
- **涉及**：拟新增 `internal/handler/task_diagnostic.go`、`task_read_access.go` 及测试；`cmd/server/router.go`；`internal/handler/daemon.go` 任务消息入口；agent/chat/inbox 响应投影；`cmd/server/listeners.go` 投影测试；必要的批量查询。
- **研发动作**：实现 GET failure-diagnostic 及授权的 task 封套；组合聊天/issue/快速创建/自动化来源 gate；任务消息读取复用同一 gate；摘要按需批量投影，禁止 N+1；使用 task_id 关联，不在 inbox.details 塞对象。
- **验收**：非法 UUID 400、跨空间/隐藏 404、既有明确拒绝 403、基础设施错误 5xx；用故障注入区分聊天等 loader 的查询错误与无记录，不能照搬吞错 gate；历史无快照 200/null；每类合法来源仍可读取；撤权/删除来源后拒绝；普通 workspace WS 无新诊断/模型/错误字段。
- **测试**：新 handler 授权矩阵、`task_failure_event_test.go`、`issue_updated_projection_test.go`、私有知识序列化测试。测试直接请求端点，不能只证明按钮不可见。
- **关联 AC**：AC04、AC08–AC10、AC13、AC14。
- **退出门槛**：完成新 gate 对旧合法调用者的影响评估；不能把 workspace-only 读权限视为新详情授权依据。

### D04 — daemon 通用诊断管线与降级

- **优先级/负责方向**：P0，运行时公共层。
- **依赖**：D01。
- **涉及**：`server/pkg/agent/agent.go`；`internal/daemon/types.go`、`daemon.go`、`client.go`；`pkg/taskfailure/diagnostic.go`；相关 fake backend 测试。
- **研发动作**：增加可选诊断；捕获启动配置快照；支持启动前失败；通用适配器从现有 reason/error 生成基础解释；传输前脱敏限长；受保护执行使用固定安全投影。
- **验收**：全部已有 adapter 不需专属改动即可兼容；成功路径不多启动进程；旧 server 接受新增可选字段；新诊断不参与重试、会话恢复与取消决策；未确定终态不生成失败快照。
- **测试**：`client_test.go` 请求序列化、`daemon_test.go` 合成 backend、`taskfailure` 纯规则与差分测试、PrivateInput/知识拒绝测试。
- **关联 AC**：AC03、AC05、AC06、AC10–AC13、AC16。

### D05 — Claude Code 专属证据接入

- **优先级/负责方向**：P1，Claude adapter。
- **依赖**：D04。
- **涉及**：`server/pkg/agent/claude.go`、相邻 Claude 测试与 fixtures。
- **研发动作**：解析终态 subtype/terminal_reason/is_error；保留可验证的模型和阶段；明确模型、认证/权限、额度、上下文错误；未知事件安全降级。
- **验收**：至少覆盖模型不可用、认证失败、额度、上下文超限、未知错误、工具错误后成功；既有 prompt_too_long 与 resume 策略不变；没有真实模型字段时显示默认/未知。
- **测试**：fake CLI JSON 流、现有 `claude_context_exhausted_test.go`、stderr 脱敏和无终态形状；禁止真实登录或推理。
- **关联 AC**：AC01、AC05、AC06、AC11、AC16。

### D06 — Codex 专属证据接入

- **优先级/负责方向**：P1，Codex adapter。
- **依赖**：D04。
- **涉及**：`server/pkg/agent/codex.go`、Codex RPC/knowledge/cleanup 测试。
- **研发动作**：阶段化记录 initialize、turn/start、turn/completed；识别实际可用结构化错误；保留模型来源；PrivateInput 同步净化；不改变 existing error 与进程回收。
- **验收**：模型拒绝/权限错误/未知失败；willRetry 后成功不留终态诊断；willRetry 后真正失败采用最终证据；握手失败与模型推理失败文案有别；私有内容不被新字段恢复。
- **测试**：fake app-server RPC、`codex_cleanup_unix_test.go`、`codex_knowledge_test.go`、已有超时/compaction/resume 测试；跨平台进程清理按既有合同验证。
- **关联 AC**：AC01、AC05、AC06、AC11、AC16。

### D07 — OpenCode 专属证据与有界补充诊断

- **优先级/负责方向**：P1，OpenCode adapter；本期不省略此任务，否则原问题仍只能得到泛化提示。
- **依赖**：D04。
- **涉及**：`server/pkg/agent/opencode.go`；拟新增 `opencode_diagnostic.go` 与测试；`models.go` 解析器复用；`launch.go` 既有调用合同。
- **研发动作**：保留 error.name/data 白名单；仅对确定失败、零工具、未取消、非私有知识运行执行设计中的 export→provider 检查；同环境、总预算、输出上限、进程回收全部可观察。
- **验收**：重现“默认模型来自未配置 provider”时显示具体原因；explicit 模型、错误 session、历史模型 A/当前失败模型 B、同会话并发输入、空目录、目录超时、未知 CLI 形状、恶意模型名、导出超量、取消均正确降级；目录缺失不自动证明模型不可用。
- **测试**：fake CLI 用 marker 检查 argv、cwd/PWD、环境一致但不打印环境值；统计执行次数≤2、工作≤4秒、总预算≤5秒，计时容差仅用于测试调度并明确记录；无法回收不通过发布门槛；断言未调用 run/login/任何推理子命令、无残留进程、无配置写入。
- **关联 AC**：AC01、AC02、AC05、AC11、AC12、AC16。
- **回滚点**：可单独撤回补充探测，保留原错误与结构化事件解析。

### D08 — Core schema、Query 与纯展示数据

- **优先级/负责方向**：P0，前端数据层。
- **依赖**：D01；可用固定 fixture 并行，真实合同联调等待 D03。
- **涉及**：拟新增 `packages/core/task-failure/{types,schema,queries,presentation,index}.ts`；`api/client.ts`、`api/schemas.ts`；types agent/chat/inbox；`package.json` exports；realtime query 失效。
- **研发动作**：新增 detail reader 和可选 summary；独立 safe parse；定义按 server/viewer/ws/task 隔离 Query key；固定复制字段投影；旧响应/未知版本降级；权限拒绝与身份变化清理。
- **验收**：坏诊断不清空宿主列表；403/404 不被解释为无错误；旧 endpoint 404 不触发更宽权限查询；不持久化诊断到 Zustand/localStorage；模型来源不从当前 agent 状态拼接。
- **测试**：`api/schemas.test.ts` 与新纯 `.test.ts`（node 环境），Query identity/撤权测试；完整矩阵只在该层维护，UI 不重复所有组合。
- **关联 AC**：AC04、AC05、AC08、AC10、AC14。

### D09 — 共享诊断组件与中英文文案

- **优先级/负责方向**：P1，共享 UI。
- **依赖**：D08。
- **涉及**：拟新增 `packages/views/common/task-failure/`；`locales/en/common.json`、`locales/zh-Hans/common.json`；现有任务失败标签 helper 的迁移。
- **研发动作**：实现 compact/inline/details；一致原因与建议；展开原始错误；复制反馈；通过 props/现有权限 hook 控制导航操作。
- **验收**：中文/英文、长文本/模型名、键盘、loading/denied/error/empty、未知类别；内容只作为文本显示；不生成任意 HTML、可执行命令或日志 URL；远端运行时不跳本地日志。
- **测试**：新组件 fixture 测试、locale parity、复制成功/失败、权限加载与拒绝、可访问名称与焦点。
- **关联 AC**：AC08、AC10、AC14、AC15。

### D10 — 收件箱、聊天、活动和执行详情接入

- **优先级/负责方向**：P1，业务 UI 集成。
- **依赖**：D03、D09。
- **涉及**：inbox-page/inbox-display；chat-message-list；execution-log-section；agents activity-tab；common/task-transcript 的 dialog/button。
- **研发动作**：使用统一 summary；选中失败时才取完整诊断；快速创建用授权 task 封套打开执行记录；修复 transcript 请求失败显示空 timeline；复用既有 agentDetail/navigation/permissions。
- **验收**：同执行各页面文字一致；刷新/WS 不漂移；unconfirmed、取消和 retry_pending 语义不变；CLI completed 但业务 quick_create_failed 且 diagnostic=null 时仍显示 body 失败；没有编辑权限的用户不能改模型；缺失任务/来源删除有明确恢复说明。
- **测试**：扩展上述已有组件测试，保留 quick-create 原始输入与 advanced form 回归；不在 app 测试重复 shared 组件规则。
- **关联 AC**：AC04、AC06–AC10、AC14、AC15。

### D11 — 合成端到端、权限和控制行为回归

- **优先级/负责方向**：P0，验证负责人；独立于主要实现复核。
- **依赖**：D02–D10 完成并联通。
- **涉及**：拟新增 `e2e/agent-failure-diagnostics.spec.ts` 及 fixtures；现有 quick-create-blocked-feedback、chat-recovery、task-lifecycle 旅程；Go 权限/事务/WS 测试。
- **研发动作**：从受控 fake runtime 经过真实 daemon 上报、HTTP、DB 和界面；Web 用 production build，Desktop 验证共享页面和平台导航；记录版本、commit、命令、环境与结果。
- **验收**：全部 AC 映射有测试证据；相同故障开启/关闭诊断时 status/retry/session 结果一致；无真实用户 CLI/账号调用；每个 DB 测试包使用明确拥有的隔离库；无凭证/私有知识外泄。
- **必测旅程**：OpenCode 缺提供商→收件箱→详情；Claude 认证→聊天；Codex willRetry→成功及真正失败；其他 adapter 未知→基础提示；旧响应→降级；权限撤销→读取拒绝；远端运行时→正确入口。
- **关联 AC**：AC01–AC16。

### D12 — 发布、回滚与维护文档

- **优先级/负责方向**：P1，集成负责人。
- **依赖**：D11。
- **涉及**：对应 server/core/views spec、运行时与故障排查文档；若调整 API/CLI 行为涉及内置 skill，同步其 source-map；发布清单。
- **研发动作**：记录 v1 合同、最低已验证工具形状/版本、发布顺序、旧端兼容、探测预算和可关闭方式；确认 patch 发布范围；保存测试证据。
- **验收**：迁移先于写入版本；旧版本回滚不要求删除 JSONB 列；现有错误/通知可用；诊断指标没有高基数或秘密标签；尚未验证的运行工具版本明确列出。
- **边界**：本任务计划不授权生产部署、发布安装包或发消息；后续用户提出发布时按已有发布流程执行。

## 3. 验收映射与规范测试归属

| 测试族 | 主负责人/层 | 断言 |
| --- | --- | --- |
| F1 协议与证据 | D01，protocol/taskfailure | 必填/可选、未知版本、冲突、字节上限、模型来源 |
| F2 适配器 | D05–D07，pkg/agent | 各 CLI 合成事件→正确证据；恢复后的工具错误不失败 |
| F3 进程与探测 | D04/D07，agent/daemon | 同环境、无推理、超时、取消、回收、零成功路径开销 |
| F4 终态事务 | D02，service | 原子保存、幂等、重试子记录、取消竞争、知识边界 |
| F5 权限和投影 | D03，handler/server | 来源矩阵、403/404/5xx、摘要批量读取、WS 不外泄 |
| F6 客户端兼容 | D08，core | 缺失/null/畸形/未知版本、Query 隔离与清理 |
| F7 共享体验 | D09/D10，views | 原因/建议、操作权限、状态、复制、i18n、键盘 |
| F8 全链路 | D11，e2e | 三首批+一通用、Web/Desktop、刷新/WS、旧版本 |

每条产品规则只在一个规范层覆盖完整矩阵；上层保留关键接线旅程。不得为凑覆盖率复制同一断言矩阵到多个组件测试。

## 4. 验证命令与环境

以下是**研发执行时**的命令合同，不表示这些检查已经运行。新增测试文件完成后再执行。所有命令从仓库根执行，DB URL 从私有环境配置读取并先核对库名；不使用用户当前 main-preview 数据库。

### 快速循环

```bash
# 纯 Go 协议与分类，不连接数据库。
go -C server test ./pkg/taskfailure ./pkg/protocol

# agent 测试必须使用 fake executable，入口阻断 ambient CLI。
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test -p 1 -parallel 2 ./pkg/agent -run 'Test.*(FailureDiagnostic|Opencode|Claude|Codex)'

# 类型、lint 与规范层测试；新增文件名按最终实现更新。
pnpm --filter @multica/core typecheck
pnpm --filter @multica/views typecheck
pnpm --filter @multica/core lint
pnpm --filter @multica/views lint
pnpm --filter @multica/core test -- task-failure api/schemas.test.ts
pnpm --filter @multica/views test -- common/task-failure
```

### 后端 DB 与集成

- 先核实 `DATABASE_URL` 对应记录中的 task-owned DB，再迁移。handler/service/server 不共用未经清理的活动数据库；测试包按预算顺序运行。
- D02/D03 聚焦回归后执行 owning package 正常与 race 检查，使用项目 agent CLI guard 和现有测试时限。`go vet -p 2 ./...` 在 `server/` 运行。
- 跨层最终执行 `pnpm typecheck`、`pnpm lint`、`pnpm test`、Go 受影响包完整测试和静态检查；`pnpm exec knip` 的新问题必须处理，既有基线分开记录。
- Web/Desktop 构建后运行 `pnpm exec playwright test e2e/agent-failure-diagnostics.spec.ts`。Web 必须 next build + next start；不能用 next dev 冷编译时间证明业务超时。
- 若采用 `make check ENV_FILE=<private-config>`，先核实其实际 DB 分配、共享连接预算与检查范围；当前 spec 要求 joint acceptance 每包新库，不可仅凭 wrapper 名称假设符合。为差异提供 task-owned launcher/分包配置，不修改生产数据库或提高共享集群限制。
- 默认不运行真实 agentintegration。若后续明确授权真实工具 smoke，单独记录版本、账号范围、模型与费用风险；它补充合成证据，不替代回归。

### 合并前证据包

保存 commit、操作系统、Node/Go/CLI fixture 版本、DB 所有权记录、关键命令、退出码、测试结果和 Web/Desktop 截图。只保存脱敏内容；明确“fixture 模拟的版本”和“真实工具验证版本”的区别。

## 5. 规模与风险估算

初步工作量约 **14–21 人日**，不是完成承诺：后端协议/权限/存储约 4–6，通用与三适配器约 4–6，共享数据/UI/集成约 4–6，跨平台验收/发布文档约 2–3。三个方向可并行，但权限组合和 OpenCode 跨版本诊断是主要不确定性；D01/D03/D07 验证后重新估算。

本期不可削减的门槛：来源授权、私有内容保护、未知降级、控制行为不变、OpenCode 原始案例覆盖。可后移的增强：其他工具专属探测、定位模型字段的路由、本机日志快捷入口、原生移动端新版 UI。
