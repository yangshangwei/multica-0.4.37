# make-check-03 浏览器失败逐项诊断

日期：2026-12-01。只读诊断；未运行浏览器、数据库、网络或测试；未修改产品或 fixture。本报告只写入当前任务 research。

## 结论

完整检查回执 exit2。浏览器结果是 **318 PASS、87 FAIL、78 SKIP、7 NOT_RUN**；87个失败块已全部分类，没有把部分通过合成为该次完整运行通过。

| 类别 | 失败数 | 已观察根因 | 后续 |
| --- | ---: | --- | --- |
| A | 66 | 测试继承 password/admin opt-in，但 check API 强制 legacy、关闭 admin；19个本可走 legacy 的测试也误走 password 分支 | 清理新完整检查的私有 env；password-only测试在独立原配置环境核对/重放 |
| B | 16 | 新 check API 的数据库身份与继承 TASK_DATABASE_NAME 不同；14个password recovery、2个notification测试在写入前拒绝 | 新check不可继承旧allocation；保留原有边界，另在核实的任务库运行 |
| C | 1 | Knowledge beforeAll 因 E2E_PASSWORD_AUTH=1 拒绝 legacy lane，连带7项未运行 | 干净legacy环境执行完整8项 |
| D | 4 | 旧E2E locator / template version 与当前已提交实现不符 | 只修测试合同，保留全部业务断言后重放 |

当前证据没有证明本次退役产品出现新的功能回归。A/B/C均在环境/fixture入口失败，不能推导其后续业务必然通过。D的当前实现、测试文件均与HEAD一致，是此前代码演进后的旧测试假设；仍需修测试并实际复验。

## 环境传播证据与最小修复

- `.context/collaboration-human-delivery/run.mjs`在spawn前合并`process.env`与allocation指定的`browser.env`；`make-check-03.json`证明该次调用lane为browser。
- `make-check.env`本身已设置`MULTICA_AUTH_MODE=legacy`，没有任何E2E/PAY241/COLLABORATION opt-in。污染来自wrapper先注入的`browser.env`，不是此文件显式选择password。
- `browser.env`含`E2E_PASSWORD_AUTH=1`、`E2E_PLATFORM_ADMIN=1`、注入的管理员账号字段、三个PAY241 recovery开关及`TASK_DATABASE_NAME=multica_human_mx3ccfh6_browser`。
- `scripts/check.sh:87`复制source env，`:91`重分配DATABASE_URL，`:118`强制legacy，`:121`关闭admin；没有清除继承的上述测试开关和原allocation身份。
- `e2e/env.ts`只对未设置字段补载`.env.worktree`或`.env`，不覆盖已有值。当前根`.env`包含password mode，但check已经显式覆盖为legacy；它没有E2E/PAY241字段。为抵御父环境及dotenv补载，私有检查env仍应显式写0/空值，不能只删行。

在**新编号私有env**中覆盖下面字段即可恢复默认legacy完整检查，不需要改造仓库check脚本，也不应修改任何fixture数据库守卫：

```dotenv
MULTICA_AUTH_MODE=legacy
E2E_PASSWORD_AUTH=0
E2E_PLATFORM_ADMIN=0
E2E_PLATFORM_ADMIN_USERNAME=
E2E_PLATFORM_ADMIN_PASSWORD=
E2E_WAIT_FOR_REGISTRATION_WINDOW=0
PAY241_S3_INFORMATION_RECOVERY_ACCEPTANCE=0
PAY241_S3_RECOVERY_ACCEPTANCE=0
PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=0
TASK_DATABASE_NAME=
```

`E2E_WAIT_FOR_REGISTRATION_WINDOW`不是此次失败根因，清零仅去除password私有fixture设置。当前browser.env没有`PAY241_TC02_REQUIREMENTS_ACCEPTANCE`，若父环境后来设过该项，应一并显式0。不要清除check生成的COLLABORATION_E2E_API_URL、renderer/source/WS字段；默认Web/native套件需要它们。

`TASK_DATABASE_NAME`留空意味着本次check不声称具有原notification/recovery allocation；既有skip应如实保留，不能把这些skip当作业务通过。若想将notification加入新完整运行，必须从check自己的真实allocation取得名字，并验证连接身份，而不能用DATABASE_URL字符串临时猜一个“期望值”绕过守卫。

## 四个独立旧测试假设

1. `e2e/core-business-agent-loops.spec.ts:230`查找`button`且名称以`Agent`结尾。真实trace `after@call@510`已包含`role=option`、`data-mention-key=agent:<目标UUID>`、`aria-label=Core runner d54879`的可用行；`packages/views/editor/extensions/categorized-mention-list.tsx:454`声明此合同。按确切agent身份定位该option，保留后续单一队列/trigger outcome/任务完成断言。失败并非未显示agent。
2. `e2e/localized-template-defaults.spec.ts:168`仍要求diagnostician `template_version:1`；`server/internal/service/builtin_agent_templates_roster.go:89`为2，现有Go test也固定2。更新预期2，保留workspace skill/agent copy不可覆盖断言。
3. `e2e/settings.spec.ts:35,42`按workspace文本作为button accessible name；`packages/views/layout/app-sidebar.tsx:895`以`aria-label=Switch workspace`命名，并将workspace名称保留在内容及aria-description。failure snapshot明确显示按钮名Switch workspace，内容E2E Workspace0。使用该按钮并断言文本/description更新，仍证明无刷新更新及reload持久化。
4. `e2e/upstream-selected-fixes.spec.ts:234,236`期待dialog名Sidebar；`packages/views/locales/en/ui.json:5`现在是Application navigation，`packages/ui/components/ui/sidebar.tsx:357`使用该标题。保留1100/851/390布局、trigger数目及返回操作，仅修对话框名字。

失败后的error-context有些记录到finally cleanup后的onboarding，不应据此推断前面功能未发生；mention真实trace给出失败前option证据。

## 重放清单与已有证据边界

- 默认legacy整套重放将重新覆盖A中19个可双模式fixture（chat actor3、chat recovery6、memory2、global navigation2、MCP market4、sidebar rail2），C的8项Knowledge及D的4项修正测试；默认整套还覆盖之前318项中的适用集合。
- A中其余47项要求password/admin配置，B中14项要求password+真实allocation。它们在当前完整运行都未到业务断言。已有任务分项PASS可作为相应独立运行证据，不能改写make-check03结果；父会话应将此表与regression-results/evidence-index逐项核对，只补缺失或源码变化后的证据。
- B中2项notification可在已核验的任务allocation下使用legacy测试；本次新check私有env留空TASK_DATABASE_NAME时它们会skip，不能当作已通过。
- 这些password/allocation失败涉及以下文件（具体case见后表；文件内可能还有未失败case，不应把文件列表当作执行结果）：

- `e2e/admin-collaboration-switches.spec.ts`
- `e2e/collaboration-administration-desktop.spec.ts`
- `e2e/collaboration-administration-web.spec.ts`
- `e2e/collaboration-business-scenarios.spec.ts`
- `e2e/collaboration-drawer-pointer.spec.ts`
- `e2e/collaboration-handoff-chain-desktop.spec.ts`
- `e2e/collaboration-handoff-chain-web.spec.ts`
- `e2e/collaboration-information-recovery.spec.ts`
- `e2e/collaboration-leave-web.spec.ts`
- `e2e/collaboration-offline-handoff.spec.ts`
- `e2e/collaboration-offline-result-notifications.spec.ts`
- `e2e/collaboration-recovery-extras.spec.ts`
- `e2e/collaboration-recovery.spec.ts`
- `e2e/collaboration-retained-attachment.spec.ts`
- `e2e/collaboration-runtime-handoff-desktop.spec.ts`
- `e2e/collaboration-runtime-handoff-web.spec.ts`
- `e2e/collaboration-selection-boundary.spec.ts`
- `e2e/collaboration-source-surface.spec.ts`
- `e2e/collaboration-terminal-reopen-web.spec.ts`
- `e2e/mcp-desktop.spec.ts`
- `e2e/password-binding-desktop.spec.ts`
- `e2e/password-branches.spec.ts`
- `e2e/password-migration.spec.ts`
- `e2e/password-registration.spec.ts`
- `e2e/platform-admin-accounts.spec.ts`
- `e2e/platform-admin-controls.spec.ts`
- `e2e/platform-admin-executions.spec.ts`
- `e2e/platform-admin-installations-read.spec.ts`
- `e2e/platform-admin-observability.spec.ts`
- `e2e/platform-admin.spec.ts`

## 全部87个失败的精确索引

编号与原始日志一致；日志行号指`.context/collaboration-human-delivery/make-check-03.log`。A/B/C/D含义见上表。

| # | 类别 | 测试位置与名称 | 直接错误 | 日志行 |
| --- | --- | --- | --- | --- |
| 1 | A | `e2e/admin-collaboration-switches.spec.ts:23:1` — a super administrator closes and reopens new collaboration issues from Settings and members follow | password login 403 | 10262 |
| 2 | A | `e2e/chat-actor-picker.spec.ts:139:1` — new chat reuses responsibility discovery, categories and keyboard selection at wide and narrow widths (en) | password registration expected 201; actual403 | 10278 |
| 3 | A | `e2e/chat-actor-picker.spec.ts:139:1` — new chat reuses responsibility discovery, categories and keyboard selection at wide and narrow widths (zh-Hans) | password registration expected 201; actual403 | 10299 |
| 4 | A | `e2e/chat-actor-picker.spec.ts:201:1` — floating chat avatar uses the same agent discovery and restores focus on Escape | password registration expected 201; actual403 | 10320 |
| 5 | A | `e2e/chat-recovery-branches.spec.ts:120:1` — upload rejection preserves text and reattaching binds exactly one file on send [fault injection] | password registration 403 | 10341 |
| 6 | A | `e2e/chat-recovery-branches.spec.ts:151:1` — removing an uploaded attachment sends only the remaining text [real API] | password registration 403 | 10357 |
| 7 | A | `e2e/chat-recovery-branches.spec.ts:175:1` — session creation rejection keeps the new draft and retries without empty navigation [fault injection] | password registration 403 | 10373 |
| 8 | A | `e2e/chat-recovery-branches.spec.ts:201:1` — message rejection retains the draft and retry persists no duplicate [fault injection] | password registration 403 | 10389 |
| 9 | A | `e2e/chat-recovery-branches.spec.ts:224:1` — repeated keyboard submit during a pending send creates only one message [latency injection] | password registration 403 | 10405 |
| 10 | A | `e2e/chat-recovery-branches.spec.ts:250:1` — late send acceptance preserves the other session's draft and selection [latency injection] | password registration 403 | 10421 |
| 11 | A | `e2e/collaboration-administration-desktop.spec.ts:11:1` — Desktop administers human collaboration in the account shell without changing execution state and recovers the receipt | password mode expected; actual legacy | 10437 |
| 12 | A | `e2e/collaboration-administration-web.spec.ts:61:1` — Web administers human collaboration with explicit succession, unchanged execution state and original receipt recovery | password mode expected; actual legacy | 10461 |
| 13 | A | `e2e/collaboration-business-scenarios.spec.ts:75:1` — S2 support ticket: humans exchange information and files, accept delivery, then reopen for rework | password registration 403 | 10485 |
| 14 | A | `e2e/collaboration-business-scenarios.spec.ts:179:1` — S3 governance: participant removal revokes access while cancellation and reopening preserve human delivery | password registration 403 | 10506 |
| 15 | A | `e2e/collaboration-business-scenarios.spec.ts:229:1` — S1 outsourcing: client, vendor manager and workspace-less engineer revise delivery and preserve approved knowledge | password registration 403 | 10527 |
| 16 | A | `e2e/collaboration-drawer-pointer.spec.ts:26:1` — Electron resource drawer keeps its titlebar close control clickable and retains drafts across every dismissal | password mode expected; actual legacy | 10548 |
| 17 | A | `e2e/collaboration-handoff-chain-desktop.spec.ts:16:1` — Electron information return shows the original requester and note before restoring responsibility | password mode expected; actual legacy | 10569 |
| 18 | A | `e2e/collaboration-handoff-chain-web.spec.ts:12:1` — Web directed handoff chain moves current todos with responsibility and only the creator completes | password mode expected; actual legacy | 10593 |
| 19 | B | `e2e/collaboration-information-recovery.spec.ts:38:3` — Web information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | recorded task DB differs from check API DB | 10625 |
| 20 | B | `e2e/collaboration-information-recovery.spec.ts:38:3` — Desktop information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | recorded task DB differs from check API DB | 10655 |
| 21 | C | `e2e/collaboration-knowledge.spec.ts:90:1` — Web external comment proposal, exact human review, correction and workspace derivation | Requires the legacy email-code lane | 10685 |
| 22 | A | `e2e/collaboration-leave-web.spec.ts:11:1` — Web creator and handler cannot leave; participant departure revokes access and rejoining preserves discussion | password mode expected; actual legacy | 10706 |
| 23 | A | `e2e/collaboration-memory-web.spec.ts:9:1` — shared context keeps concurrent edits, restores versions, and permits historical purge after closure | password registration 403 | 10738 |
| 24 | A | `e2e/collaboration-memory-web.spec.ts:154:1` — shared context recovers a lost save response with its original request after reload | password registration 403 | 10760 |
| 25 | B | `e2e/collaboration-notifications-page.spec.ts:24:3` — Web collaboration notifications: complete filters, exact targets, processing and restored list/detail | recorded task DB differs from check API DB | 10782 |
| 26 | B | `e2e/collaboration-notifications-page.spec.ts:24:3` — Desktop collaboration notifications: complete filters, exact targets, processing and restored list/detail | recorded task DB differs from check API DB | 10799 |
| 27 | A | `e2e/collaboration-offline-handoff.spec.ts:12:3` — Web offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | password mode expected; actual legacy | 10816 |
| 28 | A | `e2e/collaboration-offline-handoff.spec.ts:12:3` — Electron offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | password mode expected; actual legacy | 10840 |
| 29 | A | `e2e/collaboration-offline-result-notifications.spec.ts:14:3` — Web offline external participant logs in to information and acceptance notifications without source inbox duplication | password mode expected; actual legacy | 10864 |
| 30 | A | `e2e/collaboration-offline-result-notifications.spec.ts:14:3` — Electron offline external participant logs in to information and acceptance notifications without source inbox duplication | password mode expected; actual legacy | 10889 |
| 31 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Web recovery extras preserve human mentions and original notification events | recorded task DB differs from check API DB | 10914 |
| 32 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Web recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | recorded task DB differs from check API DB | 10938 |
| 33 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Web recovery extras preserve offline and delayed protected reads across participant and source membership loss | recorded task DB differs from check API DB | 10962 |
| 34 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Desktop recovery extras preserve human mentions and original notification events | recorded task DB differs from check API DB | 10986 |
| 35 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Desktop recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | recorded task DB differs from check API DB | 11010 |
| 36 | B | `e2e/collaboration-recovery-extras.spec.ts:15:5` — Desktop recovery extras preserve offline and delayed protected reads across participant and source membership loss | recorded task DB differs from check API DB | 11034 |
| 37 | B | `e2e/collaboration-recovery.spec.ts:36:3` — Web recovery priority and handler contention preserve original receipts in both submission orders | recorded task DB differs from check API DB | 11058 |
| 38 | B | `e2e/collaboration-recovery.spec.ts:43:3` — Web recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | recorded task DB differs from check API DB | 11088 |
| 39 | B | `e2e/collaboration-recovery.spec.ts:50:3` — Web recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | recorded task DB differs from check API DB | 11118 |
| 40 | B | `e2e/collaboration-recovery.spec.ts:36:3` — Desktop recovery priority and handler contention preserve original receipts in both submission orders | recorded task DB differs from check API DB | 11148 |
| 41 | B | `e2e/collaboration-recovery.spec.ts:43:3` — Desktop recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | recorded task DB differs from check API DB | 11178 |
| 42 | B | `e2e/collaboration-recovery.spec.ts:50:3` — Desktop recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | recorded task DB differs from check API DB | 11208 |
| 43 | A | `e2e/collaboration-retained-attachment.spec.ts:141:3` — Web human creation and file delivery stay atomic from its first private upload through restart | password mode expected; actual legacy | 11238 |
| 44 | A | `e2e/collaboration-retained-attachment.spec.ts:141:3` — Electron human creation and file delivery stay atomic from its first private upload through restart | password mode expected; actual legacy | 11263 |
| 45 | A | `e2e/collaboration-retained-attachment.spec.ts:156:1` — Web and Electron retain exact comment file bytes and original history after display removal, deletion, refresh and cross-client restart | password mode expected; actual legacy | 11288 |
| 46 | A | `e2e/collaboration-runtime-handoff-desktop.spec.ts:14:1` — Electron historical deep link opens the human task and preserves full comment recovery | password mode expected; actual legacy | 11313 |
| 47 | A | `e2e/collaboration-runtime-handoff-web.spec.ts:10:1` — Historical source API preserves a run's startup version after the human shared document changes | password mode expected; actual legacy | 11338 |
| 48 | A | `e2e/collaboration-runtime-handoff-web.spec.ts:45:1` — Web human discussion preserves pagination, full text and historical source ACLs | password mode expected; actual legacy | 11367 |
| 49 | A | `e2e/collaboration-selection-boundary.spec.ts:12:1` — AC87 Web and actual Electron hide subtask creation for shared body/comment selections while ordinary children retain it | password mode expected; actual legacy | 11396 |
| 50 | A | `e2e/collaboration-source-surface.spec.ts:11:1` — Web and Electron source list, board, timeline and comments preserve external identity and scoped layout order | password registration 403 | 11420 |
| 51 | A | `e2e/collaboration-terminal-reopen-web.spec.ts:10:1` — Web creator accepts and reopens a human task; discussion and delivery history survive without shared execution | password mode expected; actual legacy | 11438 |
| 52 | D | `e2e/core-business-agent-loops.spec.ts:175:1` — G6 a plain comment re-engages the assignee, an @mention engages another agent and /note engages none | old button/Agent mention locator; actual option row | 11470 |
| 53 | A | `e2e/global-scope-navigation.spec.ts:197:3` — Web sidebar disclosure and navigation history preserve collaboration filters and scroll positions | password registration 403 | 11502 |
| 54 | A | `e2e/global-scope-navigation.spec.ts:197:3` — Desktop sidebar disclosure and navigation history preserve collaboration filters and scroll positions | password registration 403 | 11519 |
| 55 | D | `e2e/localized-template-defaults.spec.ts:144:1` — diagnostician API creation preserves workspace skill and agent copies | template_version expected1; actual2 | 11536 |
| 56 | A | `e2e/mcp-desktop.spec.ts:79:1` — native desktop MCP preserves collection, settings and agent discovery flows | password registration expected 201; actual403 | 11569 |
| 57 | A | `e2e/mcp-market.spec.ts:144:1` — uses the collection canvas and adapts template columns to the available width | password registration expected 201; actual403 | 11585 |
| 58 | A | `e2e/mcp-market.spec.ts:188:1` — creates and explicitly assigns all sixteen recipes, preserves source after rename, and reuses an instance from an agent | password registration expected 201; actual403 | 11602 |
| 59 | A | `e2e/mcp-market.spec.ts:400:1` — retries a failed assignment without recreating the saved MCP or repeating successful grants | password registration expected 201; actual403 | 11619 |
| 60 | A | `e2e/mcp-market.spec.ts:433:1` — a member can discover templates and reuse a workspace instance for their agent without creating one | password registration expected 201; actual403 | 11636 |
| 61 | A | `e2e/password-binding-desktop.spec.ts:10:1` — an existing Desktop account binds password login without losing its history | password_available expected true; actualfalse | 11653 |
| 62 | A | `e2e/password-branches.spec.ts:49:3` — password authentication branch recovery › invalid username preserves registration fields and can be corrected without restarting | password mode expected; actual legacy | 11669 |
| 63 | A | `e2e/password-branches.spec.ts:75:3` — password authentication branch recovery › five-character password error can be corrected to the supported six-character minimum | password mode expected; actual legacy | 11692 |
| 64 | A | `e2e/password-branches.spec.ts:98:3` — password authentication branch recovery › overlong pasted password is rejected and accepts the corrected 128-character boundary | password mode expected; actual legacy | 11715 |
| 65 | A | `e2e/password-branches.spec.ts:123:3` — password authentication branch recovery › whitespace-only display name reaches server validation and keeps credentials for correction | password mode expected; actual legacy | 11738 |
| 66 | A | `e2e/password-branches.spec.ts:146:3` — password authentication branch recovery › duplicate username after normalization leaves the original identity and password intact | password mode expected; actual legacy | 11761 |
| 67 | A | `e2e/password-branches.spec.ts:172:3` — password authentication branch recovery › incorrect password preserves the login form and a corrected retry restores the same identity | password mode expected; actual legacy | 11784 |
| 68 | A | `e2e/password-branches.spec.ts:196:3` — password authentication branch recovery › unknown account gives a generic error and can sign in after the account is created | password mode expected; actual legacy | 11807 |
| 69 | A | `e2e/password-branches.spec.ts:218:3` — password authentication branch recovery › lost registration response offers sign-in recovery for the account the server already created | password mode expected; actual legacy | 11830 |
| 70 | A | `e2e/password-branches.spec.ts:254:3` — password authentication branch recovery › network failure during login keeps credentials and succeeds after connection recovery | password mode expected; actual legacy | 11853 |
| 71 | A | `e2e/password-branches.spec.ts:284:3` — password authentication branch recovery › temporary authentication service failure preserves the form and permits a real retry | password mode expected; actual legacy | 11876 |
| 72 | A | `e2e/password-branches.spec.ts:314:3` — password authentication branch recovery › Retry-After disables login submissions until cooldown ends without discarding credentials | password mode expected; actual legacy | 11899 |
| 73 | A | `e2e/password-branches.spec.ts:358:3` — password authentication branch recovery › pending registration locks the form and ignores repeated native submissions | password mode expected; actual legacy | 11922 |
| 74 | A | `e2e/password-migration.spec.ts:13:5` — intranet password migration › legacy setup returns to the original identity and workspace | password mode expected; actual legacy | 11945 |
| 75 | A | `e2e/password-migration.spec.ts:13:5` — intranet password migration › temporary recovery returns to the original identity and workspace | password mode expected; actual legacy | 11961 |
| 76 | A | `e2e/password-registration.spec.ts:8:3` — intranet password registration › confirmed password registers without email and a second device keeps the same identity | password mode expected; actual legacy | 11977 |
| 77 | A | `e2e/password-registration.spec.ts:84:3` — intranet password registration › confirmation requires an exact match and password visibility stays independent | Register button absent on legacy login | 11993 |
| 78 | A | `e2e/platform-admin-accounts.spec.ts:24:3` — platform account administration › account controls, lost response recovery, forced password change and observer UI | password login 403 | 12013 |
| 79 | A | `e2e/platform-admin-controls.spec.ts:10:3` — platform execution controls › admission receipts and original-key recovery survive a lost cancellation response and reload | password login 403 | 12029 |
| 80 | A | `e2e/platform-admin-executions.spec.ts:11:3` — platform execution metadata › private metadata, filters, cursor, attempt detail and original content permissions | password login 403 | 12045 |
| 81 | A | `e2e/platform-admin-installations-read.spec.ts:14:3` — managed installation read model › real enrollment and binding keep client, daemon and engine status separate | password login 403 | 12061 |
| 82 | A | `e2e/platform-admin-observability.spec.ts:15:3` — platform observability › windowed metrics, active alerts, original-key recovery and observer boundaries | password login 403 | 12077 |
| 83 | A | `e2e/platform-admin.spec.ts:36:3` — platform administration access › zero-workspace cookie access, ordinary-user denial, and live role revocation | password mode expected; actual legacy | 12093 |
| 84 | D | `e2e/settings.spec.ts:5:3` — Settings › updating workspace name reflects in sidebar immediately | workspace text mistaken for accessible button name | 12109 |
| 85 | A | `e2e/sidebar-icon-rail.spec.ts:274:3` — Web collapsed sidebar keeps common icons, overflow navigation and restored width | password registration 403 | 12134 |
| 86 | A | `e2e/sidebar-icon-rail.spec.ts:274:3` — Desktop collapsed sidebar keeps common icons, overflow navigation and restored width | password registration 403 | 12151 |
| 87 | D | `e2e/upstream-selected-fixes.spec.ts:198:3` — selectively merged upstream regressions › keeps one usable Inbox sidebar toggle in split view and a way back at compact widths | old Sidebar dialog name; actual Application navigation | 12168 |

## 七项未运行

全部来自`collaboration-knowledge.spec.ts`的同一beforeAll失败：107行purge、139行GET恢复、189行明确拒绝解锁、215行历史来源、256行target-only管理员、289行expiry、317行真实Desktop。它们是NOT_RUN而非SKIP/PASS；修复环境后应运行该文件完整8项。

## 诊断限制

本报告未执行修复或测试；未确认A/B修复后业务终态。现有日志/trace可以确定入口环境冲突及D的具体旧断言，但完整运行仍需新回执。未访问真实用户账号、商业模型、部署数据库，也未修改任何env文件。
