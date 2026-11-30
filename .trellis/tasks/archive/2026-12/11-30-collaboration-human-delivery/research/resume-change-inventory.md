# 当前任务改动与提交边界盘点

快照时间：2026-11-30T21:27:44.571190+00:00。HEAD `4e6af7d14c6c96c0d44a3070afa25fc10ba1e9c2`。只读盘点，未stage/commit/archive，未运行测试或读取artifact/env内容；本代理仅写此报告及私有JSON清单。

## 数量与边界

本快照逐文件展开 `git status --porcelain=v1 -z --untracked-files=all`，共 **9344个dirty/untracked文件**，其中 **724个已跟踪修改/删除、8620个未跟踪文件**。默认status会折叠目录，不能把其约1300个展示项当作实际文件数量。

| 分类 | 数量 | 提交建议 |
| --- | ---: | --- |
| `current_task_code` | 217 | 可纳入任务工作提交（仅路径归属已确认，质量门禁由root决定） |
| `current_task_docs` | 40 | 可纳入任务工作提交（仅路径归属已确认，质量门禁由root决定） |
| `current_task_generated_docs` | 6 | 可纳入任务工作提交（仅路径归属已确认，质量门禁由root决定） |
| `current_task_generated_sqlc` | 3 | 可纳入任务工作提交（仅路径归属已确认，质量门禁由root决定） |
| `current_task_record` | 28 | 任务记录；与产品改动分组，按Trellis收尾 |
| `current_task_tests` | 479 | 可纳入任务工作提交（仅路径归属已确认，质量门禁由root决定） |
| `excluded_historical_artifact` | 8571 | 排除并原样保留 |

可纳入产品/代码/测试/规范的精确路径共 **745个**，任务记录 **28个**，排除旧artifact **8571个**，尚未归属 **0个**。清单位于 `.context/collaboration-human-delivery/resume-change-inventory.json`，含全部逐文件分类、Git状态、产品工作区SHA256及独立allowlist。该JSON是私有操作证据，不加入提交。

`research/execution-log.md`记录实施基线tracked clean，原有untracked产物保留。此依据支持本任务已跟踪变更的来源，但不能单凭路径断言每个未跟踪artifact的作者或创建时间；本盘点按当前任务关系排除所有历史/其他任务产物，未删除它们。

## 当前任务工作提交范围

- `server/internal/collaboration`、`service/collaboration*`、对应handler/router/daemon/CLI及迁移890：人工权限/交付解耦，共享执行永久拒绝与存量终止收尾。大量删除的producer与正向运行fixture属于同一退役修改。
- 普通issue/delivery/project/task消费者只调整已删stage依赖的调用，相关budget/knowledge/consumed-read测试改用人工或历史fixture；不是普通AI业务重构。
- `packages/core/collaboration`、`api/client`、`admin`、普通completion授权调用与测试：服务器v1合同、旧草稿/原请求、历史知识排除、人类生命周期兼容。
- `packages/views/collaboration`、`admin`、中英文locale及保留E2E：移除执行面板，保留人的创建/讨论/交付/验收与资料；Web/Desktop共用实现。
- CI/native checker及Windows脚本：删除共享执行专用验收，保留普通进程归属与安装器辅助；新`windows-service-ownership.ps1`是原有普通helper的保留落点。
- 产品文档、内置skill、Trellis规范与`server/internal/docs/content/`生成bundle属于本任务说明同步。sqlc三个生成Go文件属于迁移/SQL合同同步；二者是必须提交的产品生成物，与浏览器测试构件不同。
- 续作新增四个既有E2E合同修补：`e2e/core-business-agent-loops.spec.ts`、`localized-template-defaults.spec.ts`、`settings.spec.ts`、`upstream-selected-fixes.spec.ts`。根因及范围见`research/resume-gate-e2e-repair.md`；建议作为单独测试修补提交/分组，便于看出与共享执行退役的关系。

所有上列路径在JSON中逐个列出，不能以目录级`git add`替代该精确清单。

## 21个新增产品/测试/规范文件

- `.trellis/spec/server/collaboration-human-delivery.md`
- `apps/desktop/scripts/windows-service-ownership.ps1`
- `e2e/fixtures/collaboration-human-workflow.ts`
- `packages/core/api/collaboration-human-contract.test.ts`
- `packages/core/collaboration/human-delivery.test.ts`
- `packages/core/collaboration/test-server.ts`
- `server/cmd/migrate/migrate_collaboration_human_delivery_test.go`
- `server/cmd/multica/cmd_collaboration_retirement_test.go`
- `server/cmd/server/collaboration_retirement_routes_test.go`
- `server/internal/cli/collaboration_retirement_test.go`
- `server/internal/daemon/collaboration_retirement_test.go`
- `server/internal/daemon/collaborationrun/retirement_test.go`
- `server/internal/handler/collaboration_ai_retirement_test.go`
- `server/internal/handler/collaboration_retirement.go`
- `server/internal/handler/collaboration_stage_retirement_test.go`
- `server/internal/service/collaboration_ai_retirement_test.go`
- `server/internal/service/collaboration_historical_runtime_test.go`
- `server/internal/service/collaboration_human_delivery_test.go`
- `server/internal/service/collaboration_retirement.go`
- `server/migrations/890_collaboration_human_delivery.down.sql`
- `server/migrations/890_collaboration_human_delivery.up.sql`

## 任务记录

当前任务目录中的PRD/design/implement/regression、上下文manifest、删除审计、三lane报告及续作报告属于本任务记录。另有一项有意跨任务记录：

- `.trellis/tasks/11-12-collaboration-real-runtime-acceptance/superseded-shared-ai.md`：只说明旧共享执行验收被本任务替代，保留原失败证据与普通AI/独立知识范围；应纳入task-record allowlist。

其他archive目录不属于此交付。不要把历史任务下未跟踪的desktop-build和旧JSONL一起提交。

## 45个纯格式噪声已由root恢复

初次盘点发现44文件只有import分组/排序，移除import块后其余字节不变；另`server/internal/service/empty_claim_cache.go`只有gofmt注释/空白变化。未将“删除退休fixture后自然格式化”的文件算入这45个，因为那些仍有语义diff。

root已经守卫并恢复这45个至HEAD原格式，回执 `.context/collaboration-human-delivery/resume-format-noise-restored.json` 保留before/after hash及完整检查时点说明。当前快照中它们全部clean，**不进入commit allowlist**。full04开始后发生了这次格式恢复，不能声称该完整运行全程源码冻结；是否需补验证由root依据实际编译时点判断。

恢复名单供审阅：

- `server/internal/handler/admin_workspace.go`
- `server/internal/handler/agent_artifact_test.go`
- `server/internal/handler/auth_password_test.go`
- `server/internal/handler/collaboration_checkpoints.go`
- `server/internal/handler/daemon_rpc.go`
- `server/internal/handler/daemon_ws.go`
- `server/internal/handler/delivery_evidence_test.go`
- `server/internal/handler/issue_iteration_test.go`
- `server/internal/handler/iteration_closure_writers_test.go`
- `server/internal/handler/iteration_history_fields_test.go`
- `server/internal/handler/iteration_list_test.go`
- `server/internal/handler/iteration_notifications.go`
- `server/internal/handler/iteration_notifications_test.go`
- `server/internal/handler/iteration_revoke_test.go`
- `server/internal/handler/lifecycle_handoff_atomic_test.go`
- `server/internal/handler/mika_agent.go`
- `server/internal/handler/password_ws_test.go`
- `server/internal/handler/plugin_hook_test.go`
- `server/internal/handler/plugin_password_test.go`
- `server/internal/handler/project_delete_concurrency_test.go`
- `server/internal/handler/project_resource_concurrency_test.go`
- `server/internal/handler/project_revision_test.go`
- `server/internal/handler/project_update_concurrency_test.go`
- `server/internal/handler/project_update_notifications_test.go`
- `server/internal/handler/project_update_test.go`
- `server/internal/handler/task_capability_test.go`
- `server/internal/handler/triage_boundary_test.go`
- `server/internal/handler/triage_test.go`
- `server/internal/handler/workspace_password_members_test.go`
- `server/internal/service/empty_claim_cache.go`
- `server/internal/service/installation_heartbeat_test.go`
- `server/internal/service/issue_budget_usage_decode_test.go`
- `server/internal/service/issue_task_transaction.go`
- `server/internal/service/iteration_closure_test.go`
- `server/internal/service/iteration_history_fields_test.go`
- `server/internal/service/iteration_membership_event_facts_test.go`
- `server/internal/service/iteration_notifications_test.go`
- `server/internal/service/managed_runtime_test.go`
- `server/internal/service/platform_account_test.go`
- `server/internal/service/platform_admin_test.go`
- `server/internal/service/plugin_password_test.go`
- `server/internal/service/resource_lock_unix.go`
- `server/internal/service/resource_lock_windows.go`
- `server/internal/service/resource_store_test.go`
- `server/internal/service/task_capability.go`

## 排除的旧产物（按目录归组）

以下仅列路径和文件数，未读取其中内容。全部逐文件路径在JSON排除集合。

| 目录 | 未跟踪文件数 |
| --- | ---: |
| `.impeccable/critique/` | 1 |
| `.impeccable/review/` | 630 |
| `.trellis/tasks/archive/2026-11/11-12-agent-squad-followup-roadmap` | 13 |
| `.trellis/tasks/archive/2026-11/11-28-shared-knowledge-library` | 547 |
| `artifacts/design/inbox-snooze-20261120/` | 9 |
| `artifacts/design/sidebar-collapse-options-20261123/` | 31 |
| `artifacts/illustrations/pelican-riding-bicycle.svg/` | 1 |
| `artifacts/illustrations/pelican-riding-bicycle_副本.svg/` | 1 |
| `artifacts/qa/agent-welcome-20261120/` | 118 |
| `artifacts/qa/branch-e2e-20261129-b22bec26b/` | 2438 |
| `artifacts/qa/core-business-e2e-20261121-kV2VvV/` | 54 |
| `artifacts/qa/full-e2e-20261120-archive/` | 64 |
| `artifacts/qa/intake-controls-20261128/` | 9 |
| `artifacts/qa/intake-ui-20261128/` | 20 |
| `artifacts/qa/issues-welcome-20261128/` | 21 |
| `artifacts/qa/issues-welcome-actions-20261128/` | 16 |
| `artifacts/qa/main-post-merge-e2e-20261124-080504/` | 3626 |
| `artifacts/qa/mcp-welcome-20261121/` | 101 |
| `artifacts/qa/my-issues-welcome-20261128/` | 12 |
| `artifacts/qa/my-issues-welcome-20261130/` | 13 |
| `artifacts/qa/quick-create-blocked-20261120/` | 326 |
| `artifacts/qa/release-acceptance-20261123-222705/` | 91 |
| `artifacts/qa/remaining-changes-20261123/` | 40 |
| `artifacts/qa/sidebar-icon-rail-20261123/` | 148 |
| `artifacts/qa/sidebar-start-work-20261122/` | 81 |
| `artifacts/qa/squad-welcome-20261120/` | 24 |
| `artifacts/qa/unified-sidebar-navigation-20261121/` | 45 |
| `packages/views/.impeccable/` | 6 |
| `server/.artifacts/material-github-runtime-20261127/` | 45 |
| `server/.artifacts/material-github-uat-20261127/` | 40 |

此外，`.context/collaboration-human-delivery/`已被根`.gitignore`的`.context`规则忽略，包含本任务私有env、运行回执、日志、浏览器产物等；不纳入提交。`apps/desktop/out/`和`apps/web/.next/`分别被out/.next规则忽略，是本机构建产物，不等同server嵌入的产品docs bundle。没有尝试加入或读取其凭据内容。

## 尚有轻微文案观察

`server/internal/service/issue.go:484`仍称机器创建受管协作子任务“only through an accepted proposal”，但本任务已删proposal materialization许可；调用的`checkStageChildCreate`只保留现有machine-parent拒绝边界。建议以后把注释表述为保留普通子任务的机器创建边界，避免让维护者寻找已移除的新proposal路径。此观察不改变运行行为，本代理未修改源码；root已要求保持当前产品字节稳定。

未发现新的实际路径归属歧义。列表是本时点快照；root在stage前须重新核对status，任何新增路径不能静默加入旧allowlist。


## 最终路径清单刷新（2026-11-30T22:18:11.084245+00:00）

原始`resume-change-inventory.json`保持不变，新清单为`.context/collaboration-human-delivery/resume-change-inventory-final.json`。本次重新读取Git逐文件状态，只新增以下路径：

- `e2e/global-scope-navigation.spec.ts`：加入产品测试allowlist；修正当前导航分组、协作标题行与创建按钮、紧凑布局真实控件的断言，属于完整验收发现的既有测试合同修补。
- `.trellis/tasks/11-30-collaboration-human-delivery/delivery.md`：加入任务记录allowlist。

最终快照为 **9346项**：产品/代码/测试/规范allowlist **746项**，任务记录 **29项**，排除历史无关artifact **8571项**，未归属 **0项**。已跟踪dirty **725项**、未跟踪文件 **8621项**，无移除路径、无Git状态变化。

已重新计算原清单内 **515个现存产品文件** 的SHA256，与原快照全部一致；原有删除项仍保持删除。排除的8571个历史artifact路径集合完全相同；45个格式恢复路径仍为clean。新测试文件的SHA256已写入最终JSON，root可据新allowlist生成浏览器重放源码manifest。

本刷新只追加本报告和写入新私有JSON，未覆盖其他任务记录、未改产品、未stage/commit，未运行测试或数据库命令。


## 交付路径清单刷新（2026-11-30T23:30:43.167484+00:00）

保留前两份JSON，新清单写入 `.context/collaboration-human-delivery/resume-change-inventory-delivery.json`。重新展开全部 Git dirty/untracked 路径，当前共 **9349项**：产品/代码/测试/规范 allowlist **748项**，任务记录 **30项**，排除历史artifact **8571项**，未归属 **0项**。其中已跟踪dirty **727项**，未跟踪 **8622项**；无已有路径移除或Git状态变化，未stage/commit/archive。

相较746项产品清单，只新增两项本轮专项补验发现的既有测试合同修补：

- `e2e/collaboration-drawer-pointer.spec.ts`
- `e2e/fixtures/collaboration-pay-creation.ts`

原清单516个现存产品文件逐一重算SHA256，**514个不变、2个有预期追加修复**：`e2e/global-scope-navigation.spec.ts` 与 `.trellis/spec/web/frontend/e2e-run-environment.md`。前者追加当前全局导航合同修复，后者记录网络证据收集器只按准确请求的取消事实分类 creation-options 读取、取消项与成功目录分开、错误诊断有界的合同；具体实现和验证由root的修复报告记录。本盘点只证明路径/字节差异，不把hash当作测试结果。原230个产品删除项仍为删除；加入两项后，748项清单含 **518个现存文件SHA256及230个删除项**。

两个新增路径的当前SHA256：

| 路径 | SHA256 |
| --- | --- |
| `e2e/collaboration-drawer-pointer.spec.ts` | `62a6ef40508c2eae9f80b936fbfd6c3d73be54e14b0ec4f382b0efc9f10af2c9` |
| `e2e/fixtures/collaboration-pay-creation.ts` | `0f3436de43e0df05522aa68ed6f2eb79f6637dc16b095df7ce036a8852e96c46` |

任务记录只新增 `research/resume-default-skips.md`，完整30个路径均在新JSON的 `task_record_allowlist`。root正同步完成最终任务文档，因此此处记录路径，不冻结或承诺任务记录内容hash。原跨任务 `11-12-collaboration-real-runtime-acceptance/superseded-shared-ai.md` 继续保留在任务记录组。

8571个排除路径与前份JSON集合完全一致，没有新增、遗漏或移动；45个先前恢复格式的文件仍全部clean，不进入产品allowlist。本轮仅追加本报告和写入新私有JSON，未读取历史artifact/env内容，未运行测试、数据库或网络命令。提交前仍应使用精确allowlist并再核对新增路径。
