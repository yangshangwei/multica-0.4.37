# make-check-04 默认浏览器跳过项核对

核对日期：2026-12-01。只读审阅既有日志、命令回执、测试源码及本任务 R01–R20 回归计划；本轮没有启动测试、API、数据库、daemon 或商业模型，没有修改测试条件。

## 结论与计数口径

`make-check-04` 于 `2026-11-30T21:11:05.809Z` 开始、`2026-11-30T22:19:07.265Z` 结束，exit2；原始浏览器结果为 **371 PASS / 2 FAIL / 117 SKIP / 0 NOT_RUN**。本报告不改写该命令的终态；后续 browser-gate 结果由主代理另行登记。

117 条 skip 均对应测试源码中既有的环境门禁。默认检查运行新分配的 legacy API，不能继承 password/admin 开关或另一套数据库的 provenance。显式关闭不匹配的开关避免了用错误环境假执行，但 skip 本身不构成通过。未把环境名、凭据或待执行计划当作业务证据。

其中 **49 条直接位于协作套件（含管理员协作创建开关）**：41 条在本任务独立运行的原始 Playwright JSON reporter 中找到**同文件、同 case 标题、最终 result.status=passed** 的记录，8 条在本次证据快照中未找到精确独立 PASS；**主代理已决定补测全部8条，当前状态为待补测，不能作为最终未测结论**。其余68条属于认证、平台后台、普通任务、发布/市场、专门原生配置、CLI 或受控 provider 专项，保留为本次默认运行未执行。

本任务回归计划“优先复用”列表中本次被跳过的关键协作旅程，均找到同名独立 PASS；这不等于所有协作专项均已执行。具体8条未执行矩阵见后文。R16/R17 明确允许在 owning service/core 与已有集成层验证，不能把它们直接扩大为所有历史专项 E2E 必跑，也不能把其他层通过写成被跳过 E2E 的通过。

证据读取方法：从 `make-check-04.log` 的117条 `- [chromium]` 行保留原 run index、路径、行号与完整名称；逐个读取 `.context/collaboration-human-delivery/e2e-*.json` 命令回执，再从其指向的 `.log` 中解析 Playwright JSON reporter，共找到26个独立报告。没有仅采信 `evidence-index.json` 或旧报告表。下表若使用 exit1 命令中的成功 case，只证明该 case；整条命令仍为失败。不同运行的父测试、子测试和重跑数不相加为唯一业务数量。

## 互斥跳过分类

按本次首先阻止默认环境执行的依赖分类；同一用例可能还需 native renderer/DB 等前置条件，不重复计数。

| 代码 | 类别 | 数量 | 直接协作 / 其他 | 本次原因 |
| --- | --- | ---: | ---: | --- |
| P | Password 认证环境 | 39 | 20 / 19 | 默认 legacy API 不提供该 password deployment |
| D | Device 认证环境 | 1 | 0 / 1 | 未启用专门 device-auth API |
| A | 管理员环境/首次初始化 | 10 | 3 / 7 | 未启用 password/admin 或 fresh admin-init deployment |
| C | 协作独占分配/provenance | 26 | 26 / 0 | 专用 permit、API/DB 身份或 PAY-241 开关不属于这套新分配环境 |
| O | 其他专项分配 | 10 | 0 / 10 | knowledge2、M1 authorization2、inbox-snooze6，需要各自 allocation |
| N | 另一组原生 renderer/API 配置 | 5 | 0 / 5 | `CHANGELOG_*` native fixture 未配置；不是所有 Desktop 都未运行 |
| M | 普通任务提及专项 | 3 | 0 / 3 | `ISSUE_MENTION_E2E` 未启用；其中1项还需 native fixture |
| F | 发布、feed、部署目录 | 5 | 0 / 5 | 资源发布3、changelog feed1、MCP directory1，需可修改的任务专用资源 |
| B | 编译后的 CLI binary | 6 | 0 / 6 | 未提供明确归属的 `MULTICA_E2E_CLI_BINARY` |
| L | 确定性本地 provider | 12 | 0 / 12 | 描述助手8、actor recommendation3、恢复焦点1未启动对应 provider |
| **合计** | | **117** | **49 / 68** | |

**真实商业模型/真实用户 AI CLI 的 opt-in：0 条。** L 类12条要求的是确定性本地 provider；O 类的 project-knowledge2 使用测试拥有的实际 daemon 与本地 `p6-local-controlled-v1` provider。它们不能被描述为“因为本任务不要求商业模型，所以跳过”。本任务没有要求调用商业模型；上述专项的准确界限是受控 runtime 未在默认环境启用。

## 当前待补测的8条协作专项

| 文件 / 数量 | 精确未执行内容 | 与本任务验收的关系和已有其他证据 |
| --- | ---: | --- |
| `collaboration-drawer-pointer.spec.ts` / 1 | Electron 原生 titlebar no-drag/坐标命中，close/Escape/backdrop 三种关闭后草稿连续性 | 与 R20 原生交互有关；detail/account 原生旅程有通过，但不能替代这条精确点击矩阵。保留为专项未执行界限。 |
| `collaboration-pay-creation.spec.ts` / 2 | 旧 PAY-241 TC-01 Web/Desktop三会话创建、空标题阻止、原 GET、同 key API replay | R01/R11 的当前创建与回执行为由 `e2e-create-delivery-legacy-01`4项及 Core/Views 覆盖；该旧专项两端的完整矩阵未执行，不能声称 TC-01 通过。 |
| `collaboration-recovery-ordinary-ui.spec.ts` / 2 | 两端普通子任务 priority/assignee 的实际 UI numeric CAS 与 versionless API 对照矩阵 | 已运行 `collaboration-recovery.spec.ts` 的两端 ordinary-child numeric API CAS；那是 API 冲突旅程，不能替代本文件完整 UI 矩阵。 |
| `collaboration-recovery-subscriptions.spec.ts` / 2 | 两端普通任务手工 subscriber、inbox、断线重连/重载、取消订阅矩阵 | 普通任务订阅专项；不在本任务关键协作旅程列表。共享任务通知已有两端独立通过，但不能当作普通 subscriber 专项通过。 |
| `collaboration-selection-boundary.spec.ts` / 1 | AC87 Web/真实 Electron 正文与评论选区不显示共享子任务入口，普通子任务保留入口，并检查 shared 零 `/sub-issue-preview` 请求 | 与 R07/R08/R20 相邻；retired preview API与普通边界有 owning-layer证据，但该跨端选区入口/网络请求矩阵未找到精确 PASS。 |

以上8条在 `make-check-04` 为 SKIP；“未找到独立PASS”只针对本次核对时本任务26个可解析报告，不推断其他历史任务从未运行。主代理已确认把全部8条纳入补测，并将 pay-creation 遗留 `AI participation` 定位器及 drawer 测试合同交由负责代理修复；本表保留补测前快照，**8条当前均为待补测，不是最终未测声明**。补测最终状态由主代理按新原始回执登记。本核对没有追加测试或放宽门禁。

## 相关必需行为的原始独立证据

- **创建与回执（R01/R11）：** `e2e-create-delivery-legacy-01` 原始 JSON 为4 PASS、exit0，含默认成员创建/关闭创建gate，以及丢失上传和创建响应后只创建一次、明确拒绝后新请求仍保留文件。完整两端人工 detail 见附录同名映射。
- **人工交付、信息/转交、通知、历史与管理员（R02/R04/R18/R19/R20）：** 49条协作 skip 中41条的同名PASS逐条见附录。`e2e-final-human-journeys-04` 本身13P/1F；其中两端 detail 各为passed，不能把整条命令计为通过。旧知识来源失败随后由新标题的 `e2e-final-knowledge-06`1P/exit0验证，不用改名后的case冒充本次skip同名映射。
- **描述辅助（R16）：** `make-check-04.log:1731` 记录 `collaboration/creation-description-assist.test.tsx`15项通过；`:468` 的 Core `api/issue-description-assist.test.ts`12项、`:426` 的 stream12项、`:2324` 的普通模态助手27项通过。它们是 owning-layer实际证据；`issue-assist-flow.spec.ts`8条本地provider完整浏览器旅程仍为skip。
- **独立知识与manual排除（R16）：** `human-final-race-04.log` JSON action=pass 明确记录 `TestKnowledgeAutomationWorkerAcceptedCreateAndCompleteRevalidation`（1924行）、`TestKnowledgeAutomationWorkerExplicitRetryRefreshesPolicy`（1972）、`TestKnowledgeAutomationWorkerLaterAcceptancePassesStaleAutomaticProposal`（2024）、`TestKnowledgeAutomationLegacyManualExclusionSurvivesRecovery`（2032）、`TestKnowledgeReacceptanceCannotReplaceOldManifestProof`（2114）。另有当前人工知识Web7项+Desktop1项最终各自通过，见 `e2e-final-human-journeys-04` 和 `e2e-final-knowledge-06` 原始报告。它们不能改写 `project-knowledge-automation.spec.ts`2条实际daemon浏览器旅程的skip。
- **普通AI与daemon（R17）：** `human-final-race-04.log` 的 `TestOrdinaryIdlePreflightFailureDoesNotAuthorizeClaim`（3309）、`TestOrdinaryIdleClaimAndR4Coexistence`（3330）、`TestOrdinaryReclaimPreservesAuthorityFences`（3364）均为action=pass；`make-check-04.log` 的 `internal/daemon`（8625）、`internal/daemon/execenv`（8627）、`cmd/multica`（8608）、`internal/service`（8668）、`pkg/agent`（8689）为包级ok。测试使用本任务确定性guard，不据此声称未跑的推荐provider或编译CLI浏览器专项通过。

## 用于同名 PASS 映射的命令回执

所有 label 均位于 `.context/collaboration-human-delivery/`，对应 `<label>.json`（命令终态）与 `<label>.log`（原始 reporter）。下列是附录实际引用的命令，完整失败历史仍保留。

| label | exitCode | 原始报告最终 case 状态 |
| --- | ---: | --- |
| `e2e-detail-legacy-04` | 0 | passed=2 |
| `e2e-final-admin-password-01` | 1 | passed=4, failed=1 |
| `e2e-final-admin-web-02` | 0 | passed=1 |
| `e2e-final-mentions-notifications-03` | 0 | passed=5 |
| `e2e-final-requirements-password-01` | 0 | passed=2 |
| `e2e-frontend-business-01` | 1 | passed=3, failed=2 |
| `e2e-frontend-business-02` | 0 | passed=2 |
| `e2e-password-human-01` | 1 | failed=3, passed=10 |
| `e2e-password-human-failures-02` | 0 | passed=3 |
| `e2e-recovery-extras-03` | 1 | passed=3, failed=1 |
| `e2e-recovery-extras-web-04` | 0 | passed=1 |
| `e2e-recovery-human-02` | 1 | passed=8, failed=1 |
| `e2e-recovery-password-01` | 1 | failed=15, passed=2 |
| `e2e-source-human-03` | 0 | passed=1 |

## 全部117条原始 skip 明细

序号为 `make-check-04.log` 的原 run index；每一行本次状态均为 SKIP。case 标题保留原始完整文本（含describe）；独立证据只匹配最内层case标题和文件路径。类别原因取自当前测试的skip表达式/fixture helper，不从失败原因反推。

| 原序号 | 文件:行 | 原始测试名称 | 类别 / 触发条件 | 同名独立PASS（仅该case） |
| ---: | --- | --- | --- | --- |
| 1 | `e2e/admin-collaboration-switches.spec.ts:23` | a super administrator closes and reopens new collaboration issues from Settings and members follow | A：`adminLaneMissing()`：password/admin 开关、注入的合成 super-admin 账号及隔离服务 | `e2e-password-human-failures-02`（command exit0） |
| 2 | `e2e/collaboration-administration-desktop.spec.ts:11` | Desktop administers human collaboration in the account shell without changing execution state and recovers the receipt | A：password/admin 开关 + `COLLABORATION_ELECTRON_RENDERER_URL`；匹配 production renderer/preload | `e2e-final-admin-password-01`（command exit1） |
| 3 | `e2e/collaboration-administration-web.spec.ts:61` | Web administers human collaboration with explicit succession, unchanged execution state and original receipt recovery | A：`E2E_PLATFORM_ADMIN=1` + `E2E_PASSWORD_AUTH=1`；独占管理员 production Web 环境 | `e2e-final-admin-web-02`（command exit0） |
| 4 | `e2e/collaboration-detail-journey.spec.ts:31` | Production Web human detail: information, delivery, revision, resubmission and exact acceptance | C：`COLLABORATION_DETAIL_PROVENANCE_FILE`；本任务 production runtime provenance permit | `e2e-detail-legacy-04`（command exit0） |
| 5 | `e2e/collaboration-detail-journey.spec.ts:31` | Electron Desktop human detail: information, delivery, revision, resubmission and exact acceptance | C：`COLLABORATION_DETAIL_PROVENANCE_FILE`；本任务 production runtime provenance permit | `e2e-detail-legacy-04`（command exit0） |
| 6 | `e2e/collaboration-drawer-pointer.spec.ts:26` | Electron resource drawer keeps its titlebar close control clickable and retains drafts across every dismissal | P：`E2E_PASSWORD_AUTH=1` + `COLLABORATION_ELECTRON_RENDERER_URL`；任务 password API 与 production renderer | **待补测；本快照无同名PASS** |
| 7 | `e2e/collaboration-handoff-chain-desktop.spec.ts:16` | Electron information return shows the original requester and note before restoring responsibility | P：`E2E_PASSWORD_AUTH=1` + `COLLABORATION_ELECTRON_RENDERER_URL`；任务 password API 与 production renderer | `e2e-password-human-01`（command exit1） |
| 8 | `e2e/collaboration-information-recovery.spec.ts:38` | Web information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | C：`PAY241_S3_INFORMATION_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/`TASK_DATABASE_NAME`/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 9 | `e2e/collaboration-information-recovery.spec.ts:38` | Desktop information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | C：`PAY241_S3_INFORMATION_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/`TASK_DATABASE_NAME`/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 10 | `e2e/collaboration-offline-handoff.spec.ts:12` | Web offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 11 | `e2e/collaboration-offline-handoff.spec.ts:12` | Electron offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 12 | `e2e/collaboration-offline-result-notifications.spec.ts:14` | Web offline external participant logs in to information and acceptance notifications without source inbox duplication | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-failures-02`（command exit0） |
| 13 | `e2e/collaboration-offline-result-notifications.spec.ts:14` | Electron offline external participant logs in to information and acceptance notifications without source inbox duplication | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-failures-02`（command exit0） |
| 14 | `e2e/collaboration-pay-creation.spec.ts:8` | Web creates one complete PAY issue through real controls and preserves its original creation identity | C：`PAY241_TC01_CREATION_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | **待补测；本快照无同名PASS** |
| 15 | `e2e/collaboration-pay-creation.spec.ts:8` | Desktop creates one complete PAY issue through real controls and preserves its original creation identity | C：`PAY241_TC01_CREATION_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | **待补测；本快照无同名PASS** |
| 16 | `e2e/collaboration-recovery-extras.spec.ts:15` | Web recovery extras preserve human mentions and original notification events | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-extras-03`（command exit1） |
| 17 | `e2e/collaboration-recovery-extras.spec.ts:15` | Web recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-password-01`（command exit1） |
| 18 | `e2e/collaboration-recovery-extras.spec.ts:15` | Web recovery extras preserve offline and delayed protected reads across participant and source membership loss | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-extras-web-04`（command exit0） |
| 19 | `e2e/collaboration-recovery-extras.spec.ts:15` | Desktop recovery extras preserve human mentions and original notification events | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-extras-03`（command exit1） |
| 20 | `e2e/collaboration-recovery-extras.spec.ts:15` | Desktop recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-password-01`（command exit1） |
| 21 | `e2e/collaboration-recovery-extras.spec.ts:15` | Desktop recovery extras preserve offline and delayed protected reads across participant and source membership loss | C：recovery 分配 + `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` + `MULTICA_DEPLOYMENT_ID` | `e2e-recovery-extras-03`（command exit1） |
| 22 | `e2e/collaboration-recovery-ordinary-ui.spec.ts:49` | Web ordinary child priority and assignee UI retain observed numeric revisions with a separate versionlessAPI control | C：recovery 分配 + `PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1` | **待补测；本快照无同名PASS** |
| 23 | `e2e/collaboration-recovery-ordinary-ui.spec.ts:49` | Desktop ordinary child priority and assignee UI retain observed numeric revisions with a separate versionlessAPI control | C：recovery 分配 + `PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1` | **待补测；本快照无同名PASS** |
| 24 | `e2e/collaboration-recovery-subscriptions.spec.ts:35` | Web ordinary subscription preserves exact comment delivery through reconnect, reload and unsubscribe | C：recovery 分配 + `PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1` | **待补测；本快照无同名PASS** |
| 25 | `e2e/collaboration-recovery-subscriptions.spec.ts:35` | Desktop ordinary subscription preserves exact comment delivery through reconnect, reload and unsubscribe | C：recovery 分配 + `PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1` | **待补测；本快照无同名PASS** |
| 26 | `e2e/collaboration-recovery.spec.ts:36` | Web recovery priority and handler contention preserve original receipts in both submission orders | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 27 | `e2e/collaboration-recovery.spec.ts:43` | Web recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 28 | `e2e/collaboration-recovery.spec.ts:50` | Web recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 29 | `e2e/collaboration-recovery.spec.ts:36` | Desktop recovery priority and handler contention preserve original receipts in both submission orders | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 30 | `e2e/collaboration-recovery.spec.ts:43` | Desktop recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 31 | `e2e/collaboration-recovery.spec.ts:50` | Desktop recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | C：`PAY241_S3_RECOVERY_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-recovery-human-02`（command exit1） |
| 32 | `e2e/collaboration-requirements-history.spec.ts:8` | Web three authorized sessions synchronize acceptance criteria and reopen complete V1 V2 V3 history | C：`PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-final-requirements-password-01`（command exit0） |
| 33 | `e2e/collaboration-requirements-history.spec.ts:8` | Desktop three authorized sessions synchronize acceptance criteria and reopen complete V1 V2 V3 history | C：`PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1` + password 开关 + 匹配 API/DB/renderer/source root | `e2e-final-requirements-password-01`（command exit0） |
| 34 | `e2e/collaboration-retained-attachment.spec.ts:141` | Web human creation and file delivery stay atomic from its first private upload through restart | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 35 | `e2e/collaboration-retained-attachment.spec.ts:141` | Electron human creation and file delivery stay atomic from its first private upload through restart | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 36 | `e2e/collaboration-retained-attachment.spec.ts:156` | Web and Electron retain exact comment file bytes and original history after display removal, deletion, refresh and cross-client restart | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 37 | `e2e/collaboration-runtime-handoff-desktop.spec.ts:14` | Electron historical deep link opens the human task and preserves full comment recovery | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 38 | `e2e/collaboration-selection-boundary.spec.ts:12` | AC87 Web and actual Electron hide subtask creation for shared body/comment selections while ordinary children retain it | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | **待补测；本快照无同名PASS** |
| 39 | `e2e/collaboration-source-surface.spec.ts:11` | Web and Electron source list, board, timeline and comments preserve external identity and scoped layout order | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-source-human-03`（command exit0） |
| 40 | `e2e/project-knowledge-automation.spec.ts:34` | web: acceptance, automatic project knowledge, actual daemon input, reopen and fresh reacceptance proof | O：`P6_RUN_DIRECTORY`；独占 production runtime、实际测试 daemon + 本地 `p6-local-controlled-v1` provider | 本次未执行；不计作PASS |
| 41 | `e2e/project-knowledge-automation.spec.ts:34` | desktop: acceptance, automatic project knowledge, actual daemon input, reopen and fresh reacceptance proof | O：`P6_RUN_DIRECTORY`；独占 production runtime、实际测试 daemon + 本地 `p6-local-controlled-v1` provider | 本次未执行；不计作PASS |
| 42 | `e2e/admin-resource-publishing.spec.ts:172` | administrator resource publishing › first resource page screenshot | F：`E2E_RESOURCE_PUBLISHING=1`；任务拥有的 API/Web/DB/managed storage | 本次未执行；不计作PASS |
| 43 | `e2e/admin-resource-publishing.spec.ts:176` | administrator resource publishing › localized responsive states and deployment-disabled feedback | F：`E2E_RESOURCE_PUBLISHING=1`；任务拥有的 API/Web/DB/managed storage | 本次未执行；不计作PASS |
| 44 | `e2e/admin-resource-publishing.spec.ts:235` | administrator resource publishing › real uploads reach Web and native markets; revisions, recovery and withdrawal preserve copies | F：`E2E_RESOURCE_PUBLISHING=1`；任务拥有的 API/Web/DB/managed storage | 本次未执行；不计作PASS |
| 82 | `e2e/auth-device.spec.ts:5` | device login authenticates a distinct user without granting another user's workspace | D：`E2E_DEVICE_AUTH=1`；API 启用 `MULTICA_DEVICE_AUTH_ENABLED=true` | 本次未执行；不计作PASS |
| 105 | `e2e/changelog-desktop.spec.ts:7` | desktop Help, tab restoration and updater action use the in-app reader | N：`CHANGELOG_ELECTRON_RENDERER_URL` + `CHANGELOG_E2E_API_URL`；retained-languages 另需 public API/DB | 本次未执行；不计作PASS |
| 107 | `e2e/changelog.spec.ts:99` | generated publication reaches an open reader and a fresh client without restart | F：`CHANGELOG_E2E_API_URL` + `CHANGELOG_E2E_FEED`；允许替换的任务 live feed | 本次未执行；不计作PASS |
| 115 | `e2e/cli-forbidden-reason.spec.ts:84` | CLI surfaces the server's 403 reason › an Observer agent's status change prints the autonomy reason, not the workspace hint (en) | B：显式 `MULTICA_E2E_CLI_BINARY` + legacy lane；测试编译后的 CLI | 本次未执行；不计作PASS |
| 116 | `e2e/cli-forbidden-reason.spec.ts:84` | CLI surfaces the server's 403 reason › an Observer agent's status change prints the autonomy reason, not the workspace hint (zh) | B：显式 `MULTICA_E2E_CLI_BINARY` + legacy lane；测试编译后的 CLI | 本次未执行；不计作PASS |
| 117 | `e2e/cli-forbidden-reason.spec.ts:95` | CLI surfaces the server's 403 reason › an ordinary member editing someone else's comment sees the server's reason | B：显式 `MULTICA_E2E_CLI_BINARY` + legacy lane；测试编译后的 CLI | 本次未执行；不计作PASS |
| 134 | `e2e/collaboration-notifications-page.spec.ts:24` | Web collaboration notifications: complete filters, exact targets, processing and restored list/detail | C：显式 `COLLABORATION_E2E_API_URL`、DB、`TASK_DATABASE_NAME`、public API；Desktop 还需 renderer | `e2e-final-mentions-notifications-03`（command exit0） |
| 135 | `e2e/collaboration-notifications-page.spec.ts:24` | Desktop collaboration notifications: complete filters, exact targets, processing and restored list/detail | C：显式 `COLLABORATION_E2E_API_URL`、DB、`TASK_DATABASE_NAME`、public API；Desktop 还需 renderer | `e2e-final-mentions-notifications-03`（command exit0） |
| 138 | `e2e/desktop-settings.spec.ts:29` | desktop Help selects Updates by keyboard and grouped settings show the stopped daemon in Chinese | N：`CHANGELOG_ELECTRON_RENDERER_URL` + `CHANGELOG_E2E_API_URL`；retained-languages 另需 public API/DB | 本次未执行；不计作PASS |
| 147 | `e2e/issue-completion-authorization.spec.ts:208` | Web enforces the explicit evidence authorization and shows a narrow keyboard flow | O：显式任务拥有的 M1 fixture file；由专用 fixture 脚本生成 | 本次未执行；不计作PASS |
| 148 | `e2e/issue-completion-authorization.spec.ts:219` | Electron renderer enforces the explicit evidence authorization in a narrow window | O：显式任务拥有的 M1 fixture file；由专用 fixture 脚本生成 | 本次未执行；不计作PASS |
| 149 | `e2e/issue-mention-picker.spec.ts:147` | comment mention discovery preserves unsent drafts (en) | M：`ISSUE_MENTION_E2E=1`；独占 mention 环境；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 150 | `e2e/issue-mention-picker.spec.ts:147` | comment mention discovery preserves unsent drafts (zh-Hans) | M：`ISSUE_MENTION_E2E=1`；独占 mention 环境；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 151 | `e2e/issue-mention-picker.spec.ts:173` | native Electron mention discovery preserves its draft without daemon execution | M：`ISSUE_MENTION_E2E=1`；独占 mention 环境；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 184 | `e2e/mcp-desktop.spec.ts:79` | native desktop MCP preserves collection, settings and agent discovery flows | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 185 | `e2e/mcp-market.spec.ts:71` | deployment MCP files appear live and saved snapshots survive updates and withdrawal | F：`E2E_MCP_TEMPLATE_DIR`；由任务 API 挂载的目录 | 本次未执行；不计作PASS |
| 201 | `e2e/password-binding-desktop.spec.ts:10` | an existing Desktop account binds password login without losing its history | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 202 | `e2e/password-branches.spec.ts:49` | password authentication branch recovery › invalid username preserves registration fields and can be corrected without restarting | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 203 | `e2e/password-branches.spec.ts:75` | password authentication branch recovery › five-character password error can be corrected to the supported six-character minimum | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 204 | `e2e/password-branches.spec.ts:98` | password authentication branch recovery › overlong pasted password is rejected and accepts the corrected 128-character boundary | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 205 | `e2e/password-branches.spec.ts:123` | password authentication branch recovery › whitespace-only display name reaches server validation and keeps credentials for correction | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 206 | `e2e/password-branches.spec.ts:146` | password authentication branch recovery › duplicate username after normalization leaves the original identity and password intact | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 207 | `e2e/password-branches.spec.ts:172` | password authentication branch recovery › incorrect password preserves the login form and a corrected retry restores the same identity | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 208 | `e2e/password-branches.spec.ts:196` | password authentication branch recovery › unknown account gives a generic error and can sign in after the account is created | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 209 | `e2e/password-branches.spec.ts:218` | password authentication branch recovery › lost registration response offers sign-in recovery for the account the server already created | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 210 | `e2e/password-branches.spec.ts:254` | password authentication branch recovery › network failure during login keeps credentials and succeeds after connection recovery | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 211 | `e2e/password-branches.spec.ts:284` | password authentication branch recovery › temporary authentication service failure preserves the form and permits a real retry | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 212 | `e2e/password-branches.spec.ts:314` | password authentication branch recovery › Retry-After disables login submissions until cooldown ends without discarding credentials | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 213 | `e2e/password-branches.spec.ts:358` | password authentication branch recovery › pending registration locks the form and ignores repeated native submissions | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 214 | `e2e/password-migration.spec.ts:13` | intranet password migration › legacy setup returns to the original identity and workspace | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 215 | `e2e/password-migration.spec.ts:13` | intranet password migration › temporary recovery returns to the original identity and workspace | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 216 | `e2e/password-registration.spec.ts:8` | intranet password registration › confirmed password registers without email and a second device keeps the same identity | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 217 | `e2e/password-registration.spec.ts:84` | intranet password registration › confirmation requires an exact match and password visibility stays independent | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 218 | `e2e/password-server-switch.spec.ts:16` | Electron server switch clears same-host credentials and closes issue windows | P：`E2E_PASSWORD_AUTH=1`；独占 password-mode 环境（binding/migration 另需迁移窗口；Desktop 另需当前 renderer/preload） | 本次未执行；不计作PASS |
| 220 | `e2e/platform-admin-accounts.spec.ts:24` | platform account administration › account controls, lost response recovery, forced password change and observer UI | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 221 | `e2e/platform-admin-controls.spec.ts:10` | platform execution controls › admission receipts and original-key recovery survive a lost cancellation response and reload | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 222 | `e2e/platform-admin-executions.spec.ts:11` | platform execution metadata › private metadata, filters, cursor, attempt detail and original content permissions | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 223 | `e2e/platform-admin-initialization.spec.ts:11` | initialized administrator changes the temporary password before entering administration | A：`E2E_ADMIN_AUTO_INIT=1`；全新初始化 deployment、显式测试 DB/server binary/API | 本次未执行；不计作PASS |
| 224 | `e2e/platform-admin-installations-read.spec.ts:14` | managed installation read model › real enrollment and binding keep client, daemon and engine status separate | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 225 | `e2e/platform-admin-observability.spec.ts:15` | platform observability › windowed metrics, active alerts, original-key recovery and observer boundaries | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 226 | `e2e/platform-admin.spec.ts:36` | platform administration access › zero-workspace cookie access, ordinary-user denial, and live role revocation | A：`E2E_PLATFORM_ADMIN=1`；隔离 password/admin deployment | 本次未执行；不计作PASS |
| 305 | `e2e/quick-create-actor-picker.spec.ts:429` | desktop renderer supports picker search and pinning without starting a daemon | N：`CHANGELOG_ELECTRON_RENDERER_URL` + `CHANGELOG_E2E_API_URL`；retained-languages 另需 public API/DB | 本次未执行；不计作PASS |
| 309 | `e2e/retained-languages-desktop.spec.ts:9` | Desktop keeps retained languages after upgrading ja preferences | N：`CHANGELOG_ELECTRON_RENDERER_URL` + `CHANGELOG_E2E_API_URL`；retained-languages 另需 public API/DB | 本次未执行；不计作PASS |
| 310 | `e2e/retained-languages-desktop.spec.ts:9` | Desktop keeps retained languages after upgrading ko preferences | N：`CHANGELOG_ELECTRON_RENDERER_URL` + `CHANGELOG_E2E_API_URL`；retained-languages 另需 public API/DB | 本次未执行；不计作PASS |
| 356 | `e2e/upstream-backports-cli.spec.ts:162` | B1 compiled CLI against the isolated API › skill labels remain typed and idempotent while issue labels still work | B：显式任务拥有的 `MULTICA_E2E_CLI_BINARY` | 本次未执行；不计作PASS |
| 357 | `e2e/upstream-backports-cli.spec.ts:196` | B1 compiled CLI against the isolated API › comment updates preserve UTF-8 files and reject stale revisions | B：显式任务拥有的 `MULTICA_E2E_CLI_BINARY` | 本次未执行；不计作PASS |
| 358 | `e2e/upstream-backports-cli.spec.ts:230` | B1 compiled CLI against the isolated API › an unrelated member and an outsider cannot update another member's comment | B：显式任务拥有的 `MULTICA_E2E_CLI_BINARY` | 本次未执行；不计作PASS |
| 377 | `e2e/collaboration-handoff-chain-web.spec.ts:12` | Web directed handoff chain moves current todos with responsibility and only the creator completes | P：`E2E_PASSWORD_AUTH=1`；任务 password production API/Web/DB | `e2e-password-human-01`（command exit1） |
| 378 | `e2e/collaboration-leave-web.spec.ts:11` | Web creator and handler cannot leave; participant departure revokes access and rejoining preserves discussion | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-frontend-business-01`（command exit1） |
| 380 | `e2e/collaboration-terminal-reopen-web.spec.ts:10` | Web creator accepts and reopens a human task; discussion and delivery history survive without shared execution | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-frontend-business-02`（command exit0） |
| 398 | `e2e/issue-assist-flow.spec.ts:59` | AI refinement through real server and task creation › refines a vague feature, preserves folded answers, merges and undoes, then persists exactly once | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 399 | `e2e/issue-assist-flow.spec.ts:102` | AI refinement through real server and task creation › handles 0 dynamic clarification questions and undo | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 400 | `e2e/issue-assist-flow.spec.ts:102` | AI refinement through real server and task creation › handles 1 dynamic clarification questions and undo | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 401 | `e2e/issue-assist-flow.spec.ts:117` | AI refinement through real server and task creation › preserves edits during generation, supports cancellation and real provider failure | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 402 | `e2e/issue-assist-flow.spec.ts:144` | AI refinement through real server and task creation › creates the unchanged manual draft after a refinement failure | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 403 | `e2e/issue-assist-flow.spec.ts:176` | AI refinement through real server and task creation › manual keeps creation reachable at desktop and phone widths with long content | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 404 | `e2e/issue-assist-flow.spec.ts:176` | AI refinement through real server and task creation › agent keeps creation reachable at desktop and phone widths with long content | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 405 | `e2e/issue-assist-flow.spec.ts:206` | AI refinement through real server and task creation › agent creation queues the refined prompt through the real API without executing a daemon | L：`E2E_ASSIST_PROVIDER_URL`；确定性本地 AI provider + 隔离 API | 本次未执行；不计作PASS |
| 428 | `e2e/quick-create-blocked-feedback.spec.ts:229` | recommendation adoption submits from the restored picker focus | L：`ACTOR_RECOMMENDATION_PROVIDER_URL`；确定性 provider（其余默认 legacy 用例未被该 skip 排除） | 本次未执行；不计作PASS |
| 454 | `e2e/quick-create-actor-picker-phase2.spec.ts:79` | recommendations require a click, adoption stays explicit, and changed text discards late results | L：本地 recommendation provider；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 455 | `e2e/quick-create-actor-picker-phase2.spec.ts:119` | actual Electron renderer adopts suggestions without running a daemon | L：本地 recommendation provider；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 456 | `e2e/quick-create-actor-picker-phase2.spec.ts:135` | Chinese narrow-screen controls expose defaults and grounded suggestions | L：本地 recommendation provider；native 场景还需 changelog renderer/API 配置 | 本次未执行；不计作PASS |
| 470 | `e2e/collaboration-business-scenarios.spec.ts:75` | S2 support ticket: humans exchange information and files, accept delivery, then reopen for rework | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-frontend-business-01`（command exit1） |
| 471 | `e2e/collaboration-business-scenarios.spec.ts:179` | S3 governance: participant removal revokes access while cancellation and reopening preserve human delivery | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-frontend-business-02`（command exit0） |
| 472 | `e2e/collaboration-business-scenarios.spec.ts:229` | S1 outsourcing: client, vendor manager and workspace-less engineer revise delivery and preserve approved knowledge | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-frontend-business-01`（command exit1） |
| 475 | `e2e/collaboration-runtime-handoff-web.spec.ts:10` | Historical source API preserves a run's startup version after the human shared document changes | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 476 | `e2e/collaboration-runtime-handoff-web.spec.ts:45` | Web human discussion preserves pagination, full text and historical source ACLs | P：`E2E_PASSWORD_AUTH=1`；独占 password production API/Web/DB，含 Desktop 的旅程还需本 checkout renderer/preload | `e2e-password-human-01`（command exit1） |
| 477 | `e2e/inbox-snooze.spec.ts:73` | Inbox snooze on owned production clients › Web group snooze survives reload, changes time, undoes and reminds the original unread group | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |
| 478 | `e2e/inbox-snooze.spec.ts:143` | Inbox snooze on owned production clients › Web failed save retains selection and custom input; another device invalidates the visible undo | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |
| 479 | `e2e/inbox-snooze.spec.ts:185` | Inbox snooze on owned production clients › Web ordinary and group mentions stay snoozed; personal mentions and assignment wake across devices while another workspace is active | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |
| 480 | `e2e/inbox-snooze.spec.ts:244` | Inbox snooze on owned production clients › Web server expiry returns original unread notifications near the top and never revives an archived plan | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |
| 481 | `e2e/inbox-snooze.spec.ts:283` | Inbox snooze on owned production clients › Web Chinese touch controls preserve keyboard focus, custom time and narrow layouts in both themes | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |
| 482 | `e2e/inbox-snooze.spec.ts:331` | Inbox snooze on owned production clients › Native Electron uses the shared snooze journey and keeps main, Snoozed and Archived tabs independent | O：`INBOX_SNOOZE_E2E_RUNTIME_READY=1`；显式 owned inbox-snooze 分配与 permit | 本次未执行；不计作PASS |

核对自检：117行；类别和117；直接协作49=同名独立PASS41+待补测8；其他68；无漏项。报告只新增核对记录，没有修改产品、测试、运行回执或历史证据。

## 最终补测回填（2026-12-01）

以上8条待补测已全部取得PASS：`password-supplement-01`中的drawer1、ordinaryUI2、subscriptions2、selection1，以及 `pay-creation-final-03`中的PAY2。前者命令总计7P/3F（还包含globalWeb通过、globalDesktop失败和PAY2失败），不能改写整条命令；后者2P/0F/0S、exit0。globalWeb/Desktop另在 `password-focused-02` 各通过，该命令本身3P/1F。49条协作默认skip现在均有独立case PASS，原117条skip仍为skip，其他68项边界不变。修复和原始失败详见主结果报告。
