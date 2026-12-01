# 前端、客户端与 CLI 消费面核对

核对日期：2026-11-30。范围仅限规划研究，未修改产品代码，未运行测试。依据根 `CLAUDE.md`、本任务 `prd.md`、实际调用点及已有测试；知识边界另核对 `.trellis/spec/{core,views}/frontend/collaboration-knowledge.md`。以下路径均相对仓库根。

## 1. 结论与删除边界

协作任务的创建、详情和评论均已复用共享 `packages/core` / `packages/views`，Web 与 Desktop 应同步修改共享实现。不能通过 `ai_policy=manual` 隐藏共享 AI，也不能按 `collaboration`、`AI`、`execution` 文件名整体删除：这些模块混有人的交付、项目知识、发布审批、历史材料。

**删除产品能力**：AI 辅助/手动模式、资源登记/提供/采纳/授权/撤销、目标切换、任务内 AI mention 投递、命令与队列控制、运行准备/实时记录/运行交接面板，以及能重新开启共享执行的管理入口。历史运行只能按退役设计保存审计与材料，不保留可执行控制台或替代个人 AI 工作台。

**保留并解耦**：人工创建/编辑/转交/补充信息/评论/参与者/交付/验收；已有手工共享记事；项目知识的人工审核及独立模型抽取；普通项目/子任务的既有工件与完成门槛；普通工作空间智能体和小队。旧 AI 作者的评论、附件、记事版本继续按真实作者归属展示。

**与后端核对后的最终收敛**：协作 managed stage 的 QA 强制依赖 collaboration run 报告，最终完成还依赖受管执行终态。因此协作任务的这套阶段工作流入口与阻断门槛一并退役，不新增手工报告引擎补位；保留 stage 元数据及普通项目/子任务的独立工件门槛。历史仅进入现有活动、结果、文件等承载面，不新建运行历史仪表盘。独立知识抽取保留，但旧 manual 任务的排除语义也必须保留，不能简单删除 predicate 后把历史任务重新纳入自动抽取。

## 2. 必改共享入口

| 范围 | 文件和符号 | 操作与注意点 |
| --- | --- | --- |
| 创建模式 | `packages/views/collaboration/creation-form.tsx` 的 `CreationForm`（约 315 行的 policy select、363 行 help）；`packages/core/collaboration/creation.ts` 的 `prepareCollaborationCreation` | 删除模式选择、提示和提交中的 `ai_policy`。当前默认 `form.aiPolicy ?? "assisted"`，只删 select 会继续隐式开启旧能力。 |
| 创建契约/草稿 | `creation-schema.ts` 的 `CollaborationCreationInputSchema`；`delivery-draft.ts` 的 `CollaborationDeliveryFormSchema`、新建 form 默认；`delivery-form.ts` 的 update 字段 | 移除新草稿的 `aiPolicy`，但显式迁移既存严格草稿。旧客户端原始 create 请求可按总体兼容约定接受 inert `ai_policy`；这不是保留可切换模式。 |
| 详情总装 | `packages/views/collaboration/collaboration-detail.tsx` 的 `CollaborationDetail` | 卸载 `CollaborationExecutionPanel` 及依赖共享执行的 `CollaborationStagePanel` / `CollaborationStageRecovery`。保留 `CollaborationWorkflow`、`CollaborationDeliveryPanel`、评论与辅助资料抽屉。 |
| 详情模式展示 | `detail-auxiliary.tsx` | 删除 details 内 policy 字段。保留 details/files/memory/knowledge/children/activity 面板及导航、焦点恢复。 |
| 操作菜单/表单 | `workflow.tsx`；core 的 `presentation.ts`、`action.ts`、`operation.ts`、`schema.ts`、`delivery-schema.ts` | 移除 `change_ai_policy` 菜单、表单、输入类型、成功码分支、恢复分支及 `CollaborationAIPolicySchema` 的活跃用途。不要删 `submit_acceptance`、`return_acceptance`、`complete`、`repair_information`。 |
| 共享执行 UI | views 的 `execution-panel.tsx`、`resource-panel.tsx`、`resource-form.tsx`、`resource-offers.tsx`、`switch-panel.tsx`、`command-history.tsx` | 移除登记/提供/采纳/授权/切换、停止/恢复/取消等待输入，以及执行请求恢复/原请求重试。不能作为折叠、高级或历史任务专属操作保留。 |
| 执行记录消费 | views 的 `run-records.tsx`、`run-handoff.tsx`；core 的 `run-records-schema.ts`、`run-handoff-schema.ts`、`run-handoff-queries.ts`、`command-history-*`、运行准备相关 schema | 活跃 UI 退役；历史引用和知识源读取按历史方案保留最小只读能力，不能未经核对全部删除。`run-handoff` 是 AI 运行交接，和人际 transfer/information handoff 是两类能力。 |
| 文案/出口 | `packages/views/locales/{en,zh-Hans}/collaboration.json`、`admin.json`；core/views 的 `collaboration/index.ts` | 删除可操作能力对应导出和中英文文案，保留历史作者/事件归属文案。避免整段删除 `execution.agent` 后破坏旧 agent 评论的作者标签。 |

### 2.1 创建描述助手是独立保留项

`packages/views/collaboration/creation-description-assist.tsx` 的 `CollaborationCreationDescriptionAssist` 只把当前 textarea / draft 接到 `packages/views/modals/issue-description-assist.tsx` 的 `IssueDescriptionAssist`，参数为 `wsId={sourceId}`、`mode="manual"`、`textFormat="plain"`。此处 `mode="manual"` 是描述优化请求语义，不是协作 `ai_policy`。

实际 API 是 `ApiClient.optimizeIssueDescription` → `POST /api/issues/optimize-description`（`packages/core/api/client.ts` 约 3371 行），支持 SSE 和旧 JSON 响应；它不登记协作资源、不给其他人的资源授权，也不产生协作 run。保留已有按钮、取消、撤销、澄清问题、当前来源权限检查、草稿身份/晚到结果隔离、弹窗扩大机制。删除 policy select 时不要误删 `size="assist"`、`onNeedsSpace` 和这套现有能力。

## 3. 评论从共享执行解耦，而非删掉 @ 人

`packages/views/collaboration/comment-composer.tsx` 目前把一次评论和 AI 指令预检耦合：

- `collaborationMentionTargetsOptions` 同时返回 `participants` 和 AI `targets`；界面已有“人”和“AI”分组。
- `publish()` 先调用 `useCollaborationCommentPreview`，含 `execution_view_version` / `suppressed_target_ids`；发现 targets 时要求第二次明确提交，再传 target versions。
- 绑定阶段测试的 `testSubject` 会读取阶段视图和代码候选，借同一个评论发送路径触发共享 AI 测试。
- 草稿、正文、回复父评论、附件、未知结果恢复是人的能力，必须留下。

需要修改的契约和实现：

| 文件/符号 | 保留 | 删除或收窄 |
| --- | --- | --- |
| core `content-schema.ts`：`CollaborationMentionTargetsSchema`、`CollaborationTriggerPreviewSchema`、`CollaborationCommentInputSchema`、`CollaborationCommentReceiptSchema` | participants、通知 recipients、正文、parent_id、附件、生命周期/参与者/账号权限 fence、幂等回执 | AI targets/grouping、`can_submit_commands`、`target_versions`、`suppressed_target_ids`、`execution_view_version`、`test_subject` 的新写入。协议兼容由服务端退役契约决定，不应让旧字段重新获得执行含义。 |
| core `comment.ts`：`prepareCollaborationComment`、`executeCollaborationComment`、`collaborationMentionMarkdown` | human mention / @all、原始请求身份、附件匹配、失权清理、source invalidation | agent/squad mention 作为执行选择；新评论不构造命令目标。 |
| core `content-queries.ts` | 评论历史、单评论、通知、参与者 mention 查询 | AI 预检专属状态与字段；若保留通知预览，改成人际通知契约。 |
| views `comment-composer.tsx` | 一次提交普通评论、回复、@人/@all、上传恢复、晚到预检不覆盖新草稿 | AI 分组/影响确认/抑制目标/小队合批提示、阶段测试输入卡。 |
| views `comment-list.tsx`、`comment-author.ts`、`comment-history.tsx` | 历史 AI 作者真实归属、回复旧评论、编辑删除权限、已删内容/附件历史 | 任何重新投递旧 AI 指令的入口；不可把历史 agent 作者改成人名。 |

新增回归重点：输入历史 `mention://agent/...` / `mention://squad/...` Markdown 或粘贴旧内容仍只产生普通评论，不产生命令；@人/@all 通知正常；旧 AI 评论仍可作为回复和结果材料来源。

## 4. API、解析与本地草稿的关键迁移风险

### 4.1 主 DTO 不是只删一个字段

`packages/core/collaboration/schema.ts` 的 `CollaborationIssueSchema` 当前强制要求 `session={id,queue_state,control_version}` 和 `capabilities.control_ai/submit_command`（约 250 行），`execution` 有可选转换及与 session 的一致性校验（约 293 行），最终 transform 又派生 `control_ai`。后端先删这些字段会导致整张人际任务解析失败。研发步骤应同步修改主 DTO、malformed-response 测试、正常人的 capability 判定及服务端旧客户端响应方案。

删除 core 的共享执行入口集中在：

- `control.ts` / `control-schema.ts`：`prepareCollaborationControl`、send/recover。
- `resource.ts` / `resource-schema.ts` / `resource-offer-schema.ts`：登记、offer/adopt/withdraw、consent/revoke。
- `switch.ts` / `switch-schema.ts`：提案、授权/撤销、提交目标切换。
- `command.ts` / `command-schema.ts`：取消等待指令。
- `execution-schema.ts`：仅在历史只读消费者仍需要的情况下留下相应最小结构，不能再由此启用执行。

`packages/core/api/client.ts` 需要删除或退役的具体方法：`changeCollaborationAIPolicy`；`controlCollaborationIssue` / `getCollaborationControlOperation`；`cancelCollaborationWaitingCommand` / `getCollaborationCommandCancelOperation`；`getCollaborationResources`、`getCollaborationResourceOptions`、`getCollaborationResourceOfferOptions`、`listCollaborationResourceOffers`、`getCollaborationResourceOffer`、`getCollaborationResourceIdentity`、`writeCollaborationResource`；`listCollaborationTargetSwitchProposals`、`getCollaborationTargetSwitchProposal`、`switchCollaborationTarget`、`getCollaborationSwitchOperation`。它们夹在需保留的 `getCollaborationParticipants`、status/fields/lifecycle 方法旁，不可按整段删除。

### 4.2 旧客户端本地请求不能锁死人的任务

`packages/core/collaboration/pending.ts` 的 `readCollaborationPendingDrafts` 当前读取所有 `multica_collaboration_draft:` 条目，按 domain 分为 actions/comments/commentChanges/discussion/execution/memory。未知或解析失败的 domain 会让 `result.error=true`，多个人工表单因此全部 disabled。

实现前明确退役规则：

1. 识别 `execution_control`、`target_switch`、`target_resource`、`cancel_command` 及 `change_ai_policy` 旧请求；不得继续 POST/replay，不得使人的表单永远等待消失的面板来恢复。
2. 可保留必要只读回执核对/退役说明，但不维持执行控制 UI；不要用 `clearCollaborationDrafts()` 大范围清理，因为它还会删除人的 delivery / stage intents。
3. `delivery-draft.ts` 的 form 为 `z.strictObject`；直接去掉 `aiPolicy`、`testSubject` 会让旧创建/评论草稿、附件选择和正文失效。明确可变草稿迁移，保留人的标题、正文、附件、recipient、parent、result basis。
4. 已发送、结果未知的不可变评论/创建请求不能静默改 body 后复用 request ID。必须通过已确认回执/服务端退役响应处理原请求，再允许新的人际意图；保持失权、跨服务器/账号清理行为。
5. 分别验证 `multica_collaboration_draft:` 与 `multica_collaboration_delivery:`；阶段和知识有独立 intent 存储，不可顺手清空。

## 5. 混合依赖：必须保留的人工能力

### 5.1 阶段与验收

`CollaborationStagePanel` / `StageRolesForm` / `StageProposalForm` / `StageDecisionForm` / `StageCodeForms` 表面上管理人的角色、范围确认、提案、审批、推进；`StageCodePanel` 还展示 PR、CI、构建、审核历史和发布信息。但后端核对证明它们属于同一 managed stage 工作流，QA 必须有 collaboration run 报告，最终完成必须有受管执行终态，不能仅删 AI 测试按钮后保留整套活跃阶段门槛。

协作任务应退役这套 managed stage 的配置/审批/推进/执行操作面，连同共享测试发起链：`StageCodePanel` 中 `canPrepareCollaborationTest`、mention query、`delivery.update({testSubject:...})`；`packages/core/collaboration/stage-test-presentation.ts` 的 `canPrepareCollaborationTest`；评论草稿与输入中的 test subject。历史测试结论和交付证据保留于现有活动、结果、文件承载面，不保留活跃 report/run 浏览控制台，不新增手工报告引擎。

`packages/core/collaboration/stage-execution.ts` 实际校验 release approval → deployment fact、rollback observation，`views/collaboration/stage-execution-history.tsx` 展示发布/回滚事实；虽然不是直接的 agent/squad queue，也因属于被退役的协作 managed stage 消费面而需清理。必须逐一检查其是否被普通项目或子任务共用，保留全局普通工件/完成规则；协作的 `stage_incomplete` / `stage_policy_exit_required` 阻断与 recovery 不得继续困住既有任务。创建初始 stage 字段只是元数据，应保留。

人的交付链保留：`workflow.tsx`、`delivery-panel.tsx`、`completion-authorization.tsx`；core `delivery-*`、`completion-*`、`information-*`、`participant-*`、`recipient-*`、`action.ts` 中人际动作。`createCollaborationHandoff` 是人际 transfer / information / acceptance，必须与 `getCollaborationRunHandoff` 的 AI 运行交接区别处理。

### 5.2 共享记事和历史

`views/collaboration/memory-panel.tsx` 允许人编辑、恢复历史、清除旧版本，且用 `can_edit` / `can_purge`，没有直接按 `control_ai` 判定。core `memory-actions.ts` 同样检查 `memory.can_edit`。服务端返回该权限时需要脱离共享执行 `control_ai`，否则删除 AI 后会连人的记事一起锁住。

`MemoryAttribution` 含历史 agent 作者、resource_owner、run link。保留真实作者和版本内容；旧 `#run-...` 导向退役后的只读材料/事实或明确的已退役状态，不重新挂载执行控制面板。不能让历史 run 链接失效导致记事无法阅读。

### 5.3 独立项目知识和自动抽取

按主任务已确认边界：保留独立项目知识抽取，它使用项目配置/模型服务，不是共享个人 daemon 或协作 business execution queue。以下是**解耦项**，不是删除项：

- `views/collaboration/knowledge-automation-status.tsx` 的 `eligible` 当前要求 `issue.ai_policy !== "manual"`。
- `core/collaboration/knowledge-automation-schema.ts` 的 `selectKnowledgeAutomationJob` 当前带 `aiPolicy` 并拒绝 manual。
- 保留准确 accepted event / submission / project 绑定、job status/retry、模型用量与错误恢复。新任务以独立项目知识策略决定资格；旧 manual 任务继续遵守已存在的“不自动抽取”语义，不能仅删除上面两处判断。实施应依赖服务端显式 eligibility / legacy exclusion 表达旧排除约束，前端不再暴露模式切换；策略迁移不能回填触发历史任务。
- `knowledge-automation-recovery.tsx` 还由 `views/projects/components/project-knowledge-policy.tsx` 引用，不能连带删除。
- `views/collaboration/knowledge-panel.tsx` 同时导出 `CollaborationKnowledgePanel` 和 `ManagedKnowledgePanel`；后者被 `settings/components/workspace-tab.tsx`、`projects/components/project-detail.tsx` 使用。
- `knowledge-sources.ts` / `knowledge-source-picker.tsx` 可以引用 memory/comment/run_record/delivery；历史 run_record 读取若保留为知识审计来源，不应被共享执行 API 清理误删。
- core 的 knowledge lease/cache/realtime 权限隔离也覆盖普通工作空间知识，保留。

## 6. 通知、路由和平台实际覆盖

| 表面 | 现状与计划边界 |
| --- | --- |
| Web | `apps/web/platform/account-workbench-route.tsx` 解析 account destination 并挂 `AccountWorkbenchPage`。共享协作创建还由 `views/layout/app-sidebar.tsx`、`views/issues/components/issues-page.tsx` → `SourceCollaborationCreation` 提供。保持 account/source 两套人际入口。 |
| Desktop | `apps/desktop/src/renderer/src/platform/account-workbench-route.tsx` 使用同一共享 Page，账户路由先 `setCurrentWorkspace(null,null)`。保留账号 scope、跨工作空间导航、账号/服务器切换清理。执行移除必须验证真正 Electron 而不是仅浏览器页面。 |
| Source 普通任务视图 | `views/collaboration/source-bridge.tsx` 的 `SourceCollaborationDetail`、`SourceCollaborationActionDialog` 负责协作 DTO 入口；保留工作空间列表的协作处理人、外部成员、转交和状态操作。core `invalidation.ts` 负责 issues/projects/iterations 失效，不能删。 |
| Mobile | 对 `apps/mobile` 实际搜索 `collaboration` / `Collaboration` 没有命中；当前未实现这个独立账号协作工作台，不应虚构需要删除的移动协作面板。本次不新增移动协作或个人 AI 界面。若 core 导出/普通 issue 类型变动，单独执行 mobile typecheck 防止间接破坏；根 pnpm typecheck/test/lint 都显式排除 mobile。 |
| 通知 | core `content-schema.ts` 的 `CollaborationNotificationSchema` 保存可选 `run_id`；只允许 ai_completed/ai_failed/ai_stopped 使用。views `notifications.tsx` 给这些历史事件命名，`notifications-page.tsx` 生成 run destination。停止产生新共享执行通知，但历史通知的读取、归档、已读及任务权限继续有效。 |
| 深链 | `packages/core/paths/account.ts` 处理 run/comment/delivery/memory hash，`collaboration-detail.tsx` 会定位 run anchor，`source-bridge.tsx` 传 runId。规划旧 run deep link 的降级和历史材料位置，不能让它启用旧面板，也不能破坏 comment/submission/memory 链接。 |
| realtime | `packages/core/realtime/collaboration.ts`、`knowledge.ts` 处理协作/权限/来源/知识失效。保留人际事件、children/source 缓存刷新、断连与失权擦除；仅删除已退役执行专属逻辑。 |

管理面也有重新启用路径：`packages/core/admin/control-schema.ts` 的 `adminCollaborationGateActions` 包含 `open_execution`，`operation-draft.ts` 保存该请求，views `admin/operations/control-form.tsx` / `control-panel.tsx` 可提交，`operation-receipt.tsx` 识别 `collaboration_execution_opened`。删除执行开门能力，保留创建开关及管理员的人际任务管理/转交/关闭/重开/记事清理。旧 admin 请求同样不能重放启用执行。

## 7. CLI 消费面

CLI 的 `collaboration` 命令组不是给人管理协作任务的通用入口，而是仅在 admitted collaboration run 内工作的能力客户端：

- `server/cmd/multica/cmd_collaboration_memory.go` 注册 `collaboration memory show/update`，`cmd_collaboration_handoff.go` 注册 `handoff show/source`，`cmd_collaboration_test_report.go` 注册 `test-report subject/submit/receipt`。
- `cmd_collaboration.go` 的 `guardCollaborationCommand`、`validateCollaborationCLI`、`runCollaborationCLI` 把普通 `issue get/comment list/comment add`、`squad activity` 路由到 `/api/collaboration/runtime/runs/...`，限定当前 issue 和 `mcb_` run capability。
- `cmd_collaboration_recall.go` 的 `issue comment content` 是运行内精确版本读取；`cmd_issue.go` 混入 collaboration flags/dispatch，普通 issue CLI 不可整删。
- `server/internal/cli/collaboration*.go` 提供 context/env、运行读取、附件回传、memory/handoff/test-report 等；`server/cmd/multica/main.go` 注册命令组并包含 namespace helper 入口；`cmd_agent.go` 有普通 API fallback 的防护。

退役时移除运行专属子命令/flags/环境注入/dispatch 并保留普通 issue/agent/squad 命令行为。带旧 collaboration env/capability 的调用应明确拒绝退役能力，绝不能因删掉 context guard 而回退为普通用户/daemon 权限。内置 skill 文档和 source map 需按根 CLAUDE 规则同步更新（由服务端范围补齐具体文件）。

已有命令回归集中在 `server/cmd/multica/cmd_collaboration{,_memory,_handoff,_recall,_output,_test_report}_test.go` 和 `server/internal/cli/collaboration*_test.go`。其中 `TestCollaborationCLIRejectsOrdinaryClientFallback`、`TestCollaborationCLIWholeCommandGuard` 的安全边界应转成退役拒绝回归，不能把历史正向执行测试直接删光后不补负向断言。

## 8. 现有回归资产与需要调整的断言

core/views 协作目录现有 138 个 `.test.ts(x)` 文件；应按行为保留/改写，不必全量重写。关键矩阵如下。

| 行为 | 现有测试入口 | 研发时增加/修改 |
| --- | --- | --- |
| 主 DTO/旧响应 | core `collaboration/schema.test.ts`、`api/collaboration.test.ts`、`api/collaboration-workflow.test.ts` | 不含 ai_policy/session/AI capabilities 的新响应可读；旧字段惯性存在不启用能力；malformed 人际权限仍拒绝。 |
| 创建和本地恢复 | views `creation-form.test.tsx`、`information-creation.test.tsx`、core `delivery.test.ts`、`delivery-form.test.tsx`、`pending.test.ts` | 无模式控件/新 payload 无 policy；旧创建、评论、附件和交付草稿可恢复；退役执行草稿不锁住人际表单、不触发写请求。 |
| 描述助手 | views `creation-description-assist.test.tsx`、`modals/issue-description-assist.test.tsx`、`modals/issue-description-assist-editor.test.tsx`；core `api/issue-description-assist.test.ts` | 保留 source 作用域、精确撤销、流取消、晚到结果不污染新草稿、失权隔离。 |
| 评论 | core `comment.test.ts`、`content-schema.test.ts`、`api/collaboration-content.test.ts`；views `comment-composer.test.tsx`、`comment-list.test.tsx` | 删除 AI 二次确认/合批正向用例，增加 agent/squad mention 无执行；保留一键普通评论、人的通知、回复旧 agent 评论、附件和未知结果。 |
| 人的交付/验收 | core `delivery-result.test.ts`、`delivery-history.test.ts`、`delivery-api.test.ts`、`handoff-schema.test.ts`、`information-*.test.ts`；views `workflow.test.tsx`、`workflow-upload.test.tsx`、`information-workflow.test.tsx`、`delivery-panel.test.tsx`、`completion-authorization.test.tsx` | 不依赖 AI policy/control/queue 即可完整完成；保留补充信息和验收历史、失权保护、不可重复提交。 |
| 删除资源与执行入口 | core `resource*.test.ts`、`switch*.test.ts`、`control*.test.ts`、`execution*.test.ts`、`api/collaboration-control.test.ts`；views `resource-panel.test.tsx`、`resource-offers.test.tsx`、`execution-panel.test.tsx` | 正向共享执行测试退役；改为新 UI/旧草稿/旧 API 不能启用与重放的证明。 |
| 阶段 | core `stage-presentation.test.ts`、`stage-code-presentation.test.ts`、`stage-execution.test.ts`、`stage-test-*.test.ts`；views `stage-panel.test.tsx`、`stage-code-panel.test.tsx`、`stage-test-flow.test.tsx`、`stage-recovery.test.tsx` | 协作 managed stage 正向操作测试退役，验证无受管阶段入口/阻断，旧任务可完成；保留 stage 元数据、普通项目/子任务工件门槛和既有历史证据。 |
| 记事/知识 | core `memory-{actions,schema,queries}.test.ts`、`knowledge-*.test.ts`、`api/collaboration-knowledge.test.ts`；views `memory-panel.test.tsx`、`knowledge-panel.test.tsx`、`knowledge-automation.test.tsx` | 无 control_ai 仍能按人际权限编辑；项目知识使用独立策略且旧 manual 排除仍生效、不追溯新增抽取，普通工作空间知识正常，历史来源仍可审计。 |
| 历史/通知/导航 | core `result-notification.test.ts`、`notification-*.test.ts`、`api/collaboration-notifications.test.ts`、`realtime/collaboration.test.ts`、`realtime/knowledge.test.ts`；views `notifications-page.test.tsx`、`run-navigation.test.tsx`、`detail-auxiliary.test.tsx`、`activity.test.tsx` | 旧 run 链接降级，历史作者/材料保留，人的已读归档与私有权限不回归。 |
| 平台 | `apps/web/platform/account-workbench-route.test.tsx`；`apps/desktop/src/renderer/src/platform/account-workbench-route.test.tsx`；views `account-workbench-page.test.tsx`、`source-bridge.test.tsx` | 两端 account/source 入口无 AI console；workspace header/身份切换/零工作空间可访问性仍正确。 |

优先复用的 E2E：

- 人际主路径：`e2e/collaboration-creation-default.spec.ts`、`collaboration-pay-creation.spec.ts`、`collaboration-detail-journey.spec.ts`、`collaboration-delivery-web.spec.ts`、`collaboration-information-recovery.spec.ts`、`collaboration-handoff-chain-{web,desktop}.spec.ts`、`collaboration-editing-web.spec.ts`、`collaboration-notifications-page.spec.ts`、`collaboration-source-surface.spec.ts`、`collaboration-retained-attachment.spec.ts`。
- 平台与混合套件：`collaboration-account-desktop.spec.ts`、`collaboration-boundaries-web.spec.ts`、`collaboration-business-scenarios.spec.ts` 包含资源场景，拆出人工保留用例，不能整文件删除。`collaboration-drawer-pointer.spec.ts` 里的旧 manual fixture/资源文案也需检查。
- 应继续运行的独立能力：`collaboration-memory-web.spec.ts`、`collaboration-knowledge.spec.ts`、`project-knowledge-automation.spec.ts`、`issue-assist-flow.spec.ts`。知识自动抽取要继续断言旧 manual 排除语义。
- `collaboration-stage-approvals.spec.ts`、`collaboration-stage-execution.spec.ts` 的协作受管阶段正向旅程退役；提取 stage 元数据、历史证据及普通工件不受影响断言，再补旧协作任务无阶段死锁回归。
- 共享执行专属正向旅程：`collaboration-resources-web`、`resource-offers-web`、`host-runtime`、`host-installed`、`host-squad`、`host-switch`、`control-journey-*`、`mention-journeys-*`、`cross-client-execution` 等应退役/重写负向拒绝验证；保留其普通工作空间对照和已交付材料断言。
- fixtures 大量发送 `ai_policy:"manual"` 或 `"assisted"`。优先把保留人工 journey 改成无 policy，并为旧字段 inert compatibility 单独保留测试，不能让所有新测试继续依赖已删除字段。

## 9. 可执行验证命令（实施阶段再跑）

仓库脚本确认为：

```bash
# 核心/共享 UI 迭代回归；Vitest 文件筛选是脚本参数
pnpm --filter @multica/core test collaboration api/collaboration realtime/collaboration
pnpm --filter @multica/views test collaboration
pnpm --filter @multica/web test platform/account-workbench-route.test.tsx
pnpm --filter @multica/desktop test account-workbench-route.test.tsx

# 完整前端质量门（根脚本排除 mobile）
pnpm typecheck
pnpm lint
pnpm test
pnpm knip

# 如触及 core 的公开类型/普通 issue 消费链，单独检查 mobile
pnpm --filter @multica/mobile typecheck

# 已启动当前 checkout 的环境后再执行人际主路径 E2E
pnpm exec playwright test e2e/collaboration-creation-default.spec.ts e2e/collaboration-detail-journey.spec.ts e2e/collaboration-delivery-web.spec.ts e2e/collaboration-notifications-page.spec.ts
pnpm exec playwright test e2e/collaboration-account-desktop.spec.ts

# CLI 的轻量范围检查，工作目录 server/
go test ./cmd/multica ./internal/cli
```

`playwright.config.ts` 不自动启动服务，只定义 chromium project、workers=1，默认从 `PLAYWRIGHT_BASE_URL` / `FRONTEND_ORIGIN` 取地址。具体安装版/Desktop/真实运行旅程可能有专门环境条件；实施时读取相应 fixture 的 guard 并记录实际执行/跳过数，不能把默认 skip 报成验证成功。当前研究只确认测试位置和命令，不声称任何套件已通过。
