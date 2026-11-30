# 实施回归结果

实现、独立审查与当前范围回归已完成。`make-check-04` 静态、14326项TS、全仓Go race/vet及构建通过，但其浏览器阶段原结果仍为失败；全量浏览器复验372项通过后，唯一失败侧栏用例与八项额外密码环境用例均已取得修复后的实际通过证据。这里按不同运行分别记录，不宣称存在一次全绿的 `make check`。未部署、发布或清空历史数据。

最终默认浏览器373个非skip场景均有最终源码的通过记录（`browser-gate-01`372项，加`password-focused-02`中的Desktop侧栏；共同Web侧栏也复测通过）。117个原skip不改写，其中49个协作场景全部有独立PASS，剩余68项的专项环境边界见 `research/resume-default-skips.md`。

## 环境与证据口径

源码基线为 `4e6af7d14c6c96c0d44a3070afa25fc10ba1e9c2`，修改保存在当前 checkout。全部数据库命令经任务的 `.context/collaboration-human-delivery/run.mjs` 验证数据库名、服务器地址和端口；各 lane 使用独立任务库。完整 `make check` 另由仓库 registry 分配 API/Go 数据库及端口。迁移测试在测试库内再创建独占 schema，不操作用户历史。Redis 补测使用独占容器，已核对 owner label、镜像、实际映射端口和 AUTH/PING。

日志和命令回执位于仓库 `.context/collaboration-human-delivery/`。每个 label 有 `.log` 和 `.json`；`evidence-index.json` 汇总已经结束的命令及具名用例。凭据仅留私有环境文件，不写入本报告。Go 数量包含父测试和子测试，重复运行之间不能相加为唯一用例数。Playwright 收集、编译成功、计划文件均不算业务通过。

真实 Web 使用 production build/start；Desktop 使用本 checkout 构建的 renderer/preload，启动真实 Electron、原生存储/下载/窗口/重启。该受控 Main harness 不等于已安装的完整生产 Main/安装器。所有普通 agent 与退役进程测试使用确定性替身及 `go-test-with-agent-cli-guard.sh`，没有调用用户安装的 AI CLI 或商业模型。

## R01–R20 证据索引

| ID | 已执行证据及结果 | 当前状态/缺口 |
| --- | --- | --- |
| R01 | Core creation/draft、Views creation；`e2e-create-delivery-legacy-01` 4 PASS，覆盖创建合同、丢失创建/上传回执、附件交付；最终 detail journey 含自己处理 | 业务场景通过；完整检查见文末 |
| R02 | `human-final-race-04` 人工交付；`e2e-detail-legacy-04` Web/Electron 2 PASS，创建→讨论/文件→交付→退回→重新交付→精确验收 | 通过 |
| R03 | service lifecycle/delivery、Views workflow；detail 自验收；business S2/reopen、`e2e-frontend-business-02` 的重开无执行 | 通过 |
| R04 | human information/handoff；password human 原运行的转交/离线转交通过；detail 补充信息往返通过 | 独立补跑12个信息子场景+10个恢复子场景通过 |
| R05 | access/service human 权限矩阵、`human-final-race-04` 918 PASS/0 SKIP；router机器身份不能代验收；实际撤销附件/讨论读取 | 通过；Redis授权缓存补测68具名通过 |
| R06 | comment/delivery Core+Views；service附件/资料/权限；extras Web/Desktop human mentions、真实201上传和失权后读取拒绝 | 通过，Web附件显示有一次间歇失败，原样单例复跑通过，保留失败记录 |
| R07 | handler退休矩阵及 `TestCollaborationRetirementProductionRoutesCannotRegisterOrDispatch`；对象无权仍404；admin不能open_execution | 通过；最终完整handler全包race通过（`make-check-03`，429.336s） |
| R08 | 普通task enqueue/start SQL锁与source/captured context隔离；真实router退休入口；retirement service无新command/run | 通过 |
| R09 | `retirement-service-race-final04` 21 PASS/0 SKIP，12 Claim+12 Permit与原proof并发，未知容量保留；migration890覆盖6种运行状态 | 通过 |
| R10 | Core API/schema human contract、旧服务器只读/切换重验/旧纯人工协议字段；router旧客户端创建与讨论 | 通用completion-authorization v1漏口已修复，Core169+Views11定向回归通过 |
| R11 | Core不可变pending、创建/评论GET原回执；recovery E2E；service原输出/评论/结果只ACK不重写 | 后端/Core通过；额外恢复10个子场景通过 |
| R12 | daemon/CLI完整7包通过；macOS native89 PASS/0 SKIP，9项必需门禁通过；service race原身份终止/重复proof/机器新输出拒绝 | macOS通过；Linux/Windows原生未执行 |
| R13 | cmd/migrate完整170 PASS/1 SKIP，internal/migrations578 PASS/0 SKIP；890 normal/race；永久false CHECK、旧enabled配置、禁止down/revive | 通过；历史评论/文件/交付10表完整行快照通过；pg_bigm实扩展用例跳过 |
| R14 | Core human-delivery/draft/pending及Views；legacy manual首创保留排除、纯退休pending不阻塞、混合未知comment不改key；Desktop账号/重启 | 通过 |
| R15 | human stage+M1 source矩阵；旧stage/queue人工完成；`human-project-move-green-01`22 PASS，含M1三模式转项目/清空、并发完成与旧快照拒绝 | 通过，普通项目删除策略保留 |
| R16 | knowledge worker/enqueue/retry/reaccept/manual排除；business人工知识审批；handler显式legacy exclusion12项race通过 | 前后端已修复并定向通过；最终production构建已完成 |
| R17 | 完整service普通业务、ordinary idle/reclaim7项；daemon/CLI7包；普通project/child/M1 artifact与source权限 | `make-check-03` 全仓 Go race 与 vet 已通过；完整命令在浏览器阶段失败 |
| R18 | retained attachment/runtime history/source ACL及原来源；`e2e-account-machine-legacy-01`10 PASS含真实历史链接/下载/重启；extras离线失权+迟到响应 | 通过；迁移历史10表快照通过 |
| R19 | Views admin创建gate、停用交接；`e2e-final-admin-password-01`4 PASS、`e2e-final-admin-web-02`1 PASS；`e2e-final-mentions-notifications-03`5 PASS | 管理员、通知与原请求恢复通过；完整检查见文末 |
| R20 | 最终 production detail、中文/英文/窄宽/200%/自己完成；account+machine10 PASS，原生深链/下载/重启/账号服务器隔离；人工handoff/history/password流程；requirements-history两端2 PASS | 业务场景通过；不声称完整安装器Main或其他操作系统通过 |

## 已完成命令

| label / 证据 | 实际结果 |
| --- | --- |
| `human-final-race-04` | 918 PASS / 0 FAIL / 0 SKIP，无race |
| `human-router-full-02` | 2265 PASS / 0 FAIL / 4 SKIP；后来删除退休交互harness，普通M1交互fixture不是断言 |
| `human-last-source-fence-01` / `human-router-final-source-03` | 283 / 135 PASS，均0 FAIL、0 SKIP |
| `human-project-move-green-01` / `human-dto-stage-http-01` | 22 / 12 PASS，均0 FAIL、0 SKIP，无race |
| `retirement-service-final02` | 3577 PASS / 0 FAIL / 18 Redis SKIP；final03曾超时，后续`make-check-03`完整service race通过 |
| `retirement-handler-full5` | 6066 PASS / 0 FAIL / 53 SKIP；final06曾超时，后续`make-check-03`完整handler race通过 |
| `retirement-service-race-final04` | 21 PASS / 0 FAIL / 0 SKIP，最终机器业务拒绝及claim/permit/proof竞态 |
| `retirement-daemon-cli-full8` | 7包均通过，含普通daemon/CLI行为 |
| `retirement-native-macos-final.jsonl` | 89具名PASS / 0 FAIL / 0 SKIP；checker9项必需测试通过 |
| `migration-full-01` / `migration-internal-02` | 170 PASS+1 pg_bigm SKIP / 578 PASS+0 SKIP，均0 FAIL |
| `retirement-migration-race-02` | populated890通过，无race |
| `sqlc-determinism.json` | 重复生成153个Go文件，hash变化0 |
| frontend `core-tests-final2.log` / `frontend-views-all-final3.log` | 106文件1481用例 / 34文件381用例通过 |
| frontend workspace typecheck/lint | 9/9 / 6/6任务通过；既有Views27条warning |
| `frontend/native-helper-tests-final.log` | Node原生辅助测试42 PASS / 0 SKIP |
| `e2e-create-delivery-legacy-01` | 4 PASS / 0 FAIL / 0 SKIP |
| `e2e-detail-legacy-04` | 2 PASS / 0 FAIL / 0 SKIP |
| `e2e-account-machine-legacy-01` | 10 PASS / 0 FAIL / 0 SKIP |
| `e2e-password-human-01` → `e2e-password-human-failures-02` | 首轮10 PASS/3 FAIL；3个失败修fixture/admin初始密码后复测全部通过，共13个唯一场景 |
| `e2e-frontend-business-01` → `e2e-frontend-business-02` | 首轮3 PASS/2 FAIL；2个失败修退休fixture后复测通过，共5个唯一场景 |
| `e2e-recovery-extras-02` → `extras-03` → `extras-web-04` | 依次2P4F / 3P1F / 1P0F，六个唯一Web/Desktop uploads/mentions/revocations最终各有通过；一次Web上传显示间歇失败仍如实保留 |
| `make-check-01` | FAIL：静态15任务通过，Core4800 PASS/1 FAIL，model discovery测试错误读取fetch wrapper mock；定向修复复测通过 |
| `make-check-02` | FAIL：运行期间新增的兼容回归处于red阶段，Core4800 PASS/5 FAIL；涉及历史知识标记和通用授权v1。随后定向修复通过，完整入口待源码稳定后重跑 |
| `make-check-03` | FAIL（exit2）：静态、14328项TS、全仓Go race/vet、Web/Desktop构建通过；Playwright 318 PASS / 87 FAIL / 78 SKIP / 7 NOT_RUN。原因和修复见下文，不改写原回执 |
| `pnpm knip` | FAIL：仓库artifact snapshot噪声1371 unlisted dependencies、10 unused files；core/views scoped仅5个既有非collaboration未使用文件。没有称为通过 |

## 最后集成补修与实测

- `make-check-03` 的静态检查和全部TS测试通过：Core4807、Views7818、Web324、Desktop1315、文档64，共14328项。脚本回归、隔离全Go race和vet均已通过；完整命令在浏览器阶段失败。
- 此后发现管理员Core parser残留“终态等于queue closed”的假设，修正为按human status category推导actions/successor，所有保留queue状态均可解析；snapshot不再因AI收尾queue变化失效。Core admin267、Views admin23定向通过。
- 最终导航首轮 `e2e-final-legacy-navigation-02` 为8 PASS/6 FAIL/0 SKIP。5个fixture问题修复后，`e2e-final-mentions-notifications-03` 为5 PASS/0 FAIL/0 SKIP，包括Web/Desktop离线提及、完整通知导航、实际已提交但丢失响应的共享上下文恢复。
- 剩余boundary来源成员评论暴露实际产品缺陷：有comment权限但无participant context时客户端未POST。`core-source-comment-red-01`正确失败，修复为空epoch保留后 `core-source-comment-green-02`通过，`e2e-final-human-journeys-04` 已实际通过。后端来源成员权限没有扩大。
- 最后迁移增强 `human-migration-history-race-02` 完整保留10表历史行，升级/重放/拒绝降级均通过。实际文件字节仍由HTTP/Web/Desktop下载验证。

## 失败与跳过说明

原始失败日志均保留：旧stage/queue正向fixture、已删除UI selector、隔离目录权限、历史schema重建遗漏890 CHECK、fixture孤立outbox、注册限流等。相应修改均在证据文件中说明，后续通过不抹除首次失败。密码注册限制使用现有Retry-After等待，不降低产品限制。

完整service原18跳过均为Redis未配置；handler原53跳过中46为Redis，其余为2个opt-in I1p95、liveGitHub、triageperf、fixtureexport、无HTTP recipes和显式未实现注入500分支各1。`redis-regressions-01` 已使用独占实例串行补跑原65个顶层跳过测试：service18、handler46、router4（含3个子测试），共68具名PASS、0 FAIL、0 SKIP，无race告警。没有把数据库协作业务用例跳过后称作完成。

## 兼容与存量

新任务不保存AI模式；人的event_seq继续使用session。旧manual及旧manual草稿保留知识排除，旧AI产物保留作者、文件、来源和交付。新客户端只向声明v1合同的服务器写入；未知请求不改key负载。旧AI接口经对象权限检查后永久410；后台、普通task、管理员和daemon不能重新取得启动权。

迁移撤销旧授权、取消waiting并请求停止。只有锁内事实可证明从未获准启动的运行才能结算；曾取得permit或终止未知的运行保持容量占用，直到原身份有效proof。没有将离线等同终止，没有清空ledger，没有破坏性清理真实历史。未连接真实部署盘点存量，发布前运维仍需按升级说明停旧writer并盘点实际运行；本任务不包含发布。

## 最终构建实际旅程（2026-12-01）

`build-web-final-03`、`build-desktop-final-04`成功，Web BUILD_ID `VWNg1pTCrvA-qFZ5ryEjK`；API通过health pid/commit及监听器核验，源码hash和构件hash见`browser-provenance-legacy-final03.json`。`e2e-final-human-journeys-04`：13 PASS / 1 FAIL / 0 SKIP。通过3项来源权限/评论/普通空间保护，2项完整Web/Electron人工交付，7项独立知识人审/修订/失权/过期/原请求恢复，以及接收人选择。唯一失败使用已删除的运行记录选择器，后续保留测试改为验证既有知识来源和访问撤销，并由 `e2e-final-knowledge-06` 通过。

管理员schema、来源成员评论与preview删除已进入这个构建。随后清除了评论权限展开中最后一条AI权限文案，并完成下述构建和组件/真实管理员验收。

最终comment菜单文案删除后的 `build-web-final-04` / `build-desktop-final-05` 均成功，Web BUILD_ID `uFlo7uPwjw49Fx2FXzV4d`。`e2e-final-admin-password-01`为4 PASS/1 FAIL/0 SKIP：真实Desktop停用账号交接/继任/原回执恢复、管理员创建gate、Web/Desktop离线结果通知通过。Web管理员同源API探针返回500，日志证明代理继承根.env旧端口；已在任务私有env固定REMOTE_API_URL到任务API并重启Web，`e2e-final-admin-web-02` 单项1 PASS/0 SKIP。未修改产品代理语义。

`e2e-final-knowledge-06`1 PASS/0 SKIP，完成历史来源候选的原摘要/来源身份/链接回落/人工撤回/零派发验证。知识8项独立流程均有最终通过证据。评论列表39项单测通过，显式保留历史Agent归属而删除AI权限提示。

最终源码协作范围补跑：`ts-collaboration-final-01` 106文件1481测试通过；`views-collaboration-final-01`33文件377测试通过。包括晚发现的管理员queue/status解耦、来源成员null epoch评论、退休preview删除和评论权限文案清理。类型与修改文件lint均已通过。

完整入口make-check03的最终源码Go关键包已通过race：cmd/server153.612s，handler429.336s，service687.167s，cmd/migrate19.495s，internal/migrations19.918s；其余Go包、vet及构建均完成，浏览器阶段失败。新增requirements-history最终构建Web/Desktop2项通过，验证多人正文同步和完整V1/V2/V3历史。

## 2026-12-01 恢复后的完整检查

`make-check-03` 已于 `2026-11-30T18:44:22.363Z` 以 exit2 结束。独立诊断逐项归类全部87个失败：66项认证环境冲突、16项旧数据库分配身份冲突、1项 Knowledge 前置环境拒绝，以及4项既有测试合同漂移。Knowledge 前置失败同时造成7项未运行。完整明细见 `research/resume-e2e-failure-analysis.md`。

环境原因是任务 wrapper 先注入 `browser.env`，其中密码登录、管理员、恢复场景开关和旧 `TASK_DATABASE_NAME` 被继承；`make check` 随后启动新的 legacy API，而这些测试开关没有被清除。新的私有 `make-check-resume.env` 显式选择默认 legacy 测试范围。密码、管理员和分配绑定的恢复场景仍以各自先前实际执行的证据记录，不将跳过写成通过，不降低数据库身份守卫。

四项旧测试按当前契约修复：普通智能体提及使用 `option`，诊断工程师模板版本为2，工作空间切换按钮使用稳定的名称并验证当前工作空间文本与描述，紧凑导航对话框名为 `Application navigation`。未改产品逻辑、超时、重试或业务断言；报告见 `research/resume-gate-e2e-repair.md`。

`make-check-04` 于 `2026-11-30T21:11:05.809Z` 启动、`2026-11-30T22:19:07.265Z` 以 exit2 结束。使用全新 registry 环境和数据库，保持完整六阶段入口：

- 静态 lint/typecheck：15/15任务通过，UI export检查通过；保留27项既有Views warning。
- TypeScript：1121文件、14326测试通过（Core4803、Views7820、Docs64、Desktop1315、Web324）。
- 脚本回归、全仓 Go race 与 vet 通过；cmd/server148.280s、handler388.251s、service663.725s、pkg/agent288.894s。普通agent使用guard，未执行用户安装的真实CLI。
- production Web/Desktop构建及隔离启动通过。
- 浏览器：371 PASS / 2 FAIL / 117 SKIP / 0 NOT_RUN。两个失败均为 `global-scope-navigation.spec.ts` Web/Desktop旧断言，要求协作标题单独填满整行，实际旁边已有独立创建plus，差值36px。没有其他失败。测试修复保留行边界、间距、不重叠、逐控件可见性及完整历史/过滤/滚动/焦点业务断言。
- 环境的API/Web/renderer均由check cleanup按PID归属停止，隔离Go数据库完成删除；API证据库保留。

`browser-gate-01` 使用任务私有脚本复用仓库 `scripts/check.sh` 的分配、数据库验证、构建、启动、全量Playwright和清理函数，完整重跑第4–6阶段，不复跑已通过的静态/TS/Go阶段，也不将原 `make-check-04` 改写为成功。该轮源码manifest含746个精确候选路径；此前745个候选路径hash不变，只新增第五个旧E2E合同修复。该轮最终结果及后续补测见下文。

45个纯Go格式噪声文件在 `make-check-04` 的早期Go阶段恢复为HEAD字节；import集合和规范化gofmt结果相同，不改变行为，但不能声称完整命令运行期间源码全程冻结。格式恢复后候选源码已固定，后续仅修改第五个E2E文件；最终browser复验以前后manifest核验字节不变。

独立检查代理另执行9/9 typecheck与6/6 lint通过。root对五个E2E文件执行 `pnpm exec eslint --config packages/eslint-config/base.js ...`，exit0；首次直接从根目录执行不带config的eslint因根目录没有flat config而退出2，这是调用配置错误，未检查源码，不计为通过。


## 浏览器复验与补齐默认跳过（2026-12-01）

`browser-gate-01` 完整重跑生产构建和默认490项浏览器场景，exit1：372 PASS / 1 FAIL / 117 SKIP / 0 NOT_RUN。Web侧栏整条旅程通过；唯一Desktop失败发生于200%缩放紧凑导航的My Issues文字裁剪断言。此前错误恢复、替换请求、深链与精确滚动均已通过。API/Web/renderer按所属PID清理完成。746路径manifest前后相同，原截图另存保留。

独立skip审计逐条分类117项，并从原始JSON查到49个协作相关skip中41个同名case的独立PASS。其余8项追加密码环境补测；其他68项仍是独立认证、发布目录、受控provider/daemon、CLI或其他专项分配，不能冒称通过。完整明细见 `research/resume-default-skips.md`。受控provider不是商业模型，未用“不需商业模型”作为这些专项的跳过解释。

`password-supplement-01` 新分配密码API/DB、production Web/Desktop，明确绑定TASK_DATABASE_NAME和原有专项开关，实际10项为7 PASS / 3 FAIL / 0 SKIP。通过原生drawer、ordinary UI两端（6子场景）、subscriptions两端、selection boundary一项（含Web/Electron），以及Web侧栏。两个PAY用例的Traffic观察器只给出Error名，尚需更精确诊断。Desktop诊断显示My Issues文字下沿355.5px，而正常overflow-auto目录视口下沿342px（scrollHeight876，字体已加载、无动画）；需要先按用户操作滚动到待测操作再验证完整可读，不能要求目录全部同时在500px高CSS视口展示。

补测新增两文件的合同修复已独立审查：新创建请求不携带模式，v1合同明确，数据库mode为NULL、历史知识排除false；响应manual仍是旧客户端只读投影。执行投影在Core为null，SQL零commands/runs/dispatches断言保留。没有新增timeout/retry/skip或改产品。

修改E2E额外base ESLint扫描中，PAY fixture原有四个import依赖声明告警导致exit1；使用ESLint API逐文件对HEAD与当前七文件做同配置比较，结果4既有、0新增/变化。仓库标准lint阶段仍已通过，不能把这次额外扫描写作零告警通过。


## 最终证据收齐

- `password-focused-02` exit1，3 PASS / 1 FAIL / 0 SKIP：两端global navigation通过，PAY Desktop通过；Web PAY读取已取消的creation-options响应时，诊断代码等待 `response.finished()` 直至360s超时。保留原失败，不记为全绿。
- `pay-creation-final-03` exit0，2 PASS / 0 FAIL / 0 SKIP / 0 flaky：完整production Web/Desktop PAY创建、空标题拒绝、三会话观察、原请求GET/result与同key重放、精确创建事件及SQL无重复、零commands/runs/dispatches均通过。Web与Desktop各一个新任务，数据记录明确status=PASSED、completed_sessions=3、actual_UI_creations=1、new_dispatches=0。
- PAY观察器仅单独登记同一请求实际 `net::ERR_ABORTED` 的creation-options GET正文取消，不将其作为成功catalog；仍必须获得匹配当前source/project的有效v1 catalog。schema、详情、写入和其他传输错误继续失败。取消诊断无无界等待，源码/独立复核与Trellis规范已同步。
- 八个新增协作补测全部有实际PASS：drawer1、ordinary UI2（6子场景）、subscriptions2、selection boundary1由 `password-supplement-01` 完成；PAY2由final03完成。父场景和子场景不相加成独立数量。
- 生产代码未因这些浏览器问题再次修改；只有已有测试契约/证据收集修复和规范说明。`make-check-04` 已通过的产品静态/TS/Go范围保持适用，未为了重复计数重跑。
- 最后七个E2E文件同配置ESLint对HEAD比较仍为4个既有依赖声明问题、0新增，`git diff --check`通过。仓库knip历史失败、标准Views warning、环境跳过和其他OS缺口保留原分类。
- 所有本轮check/replay的任务API/Web/renderer按归属清理；之前任务服务及专用Redis亦经PID/cid、命令或镜像/owner label核验后停止。保留证据数据库、Redis容器与失败日志，没有清理用户历史。

源码交付清单为748个产品/测试/spec路径，排除8571个既有历史产物。45个纯格式噪声文件已恢复，未纳入提交；提交前再次核对候选清单与内容hash。完整索引在 `.context/collaboration-human-delivery/evidence-index.json`，包括170条已完成命令；plain reporter计数与JSON报告分开提取。
