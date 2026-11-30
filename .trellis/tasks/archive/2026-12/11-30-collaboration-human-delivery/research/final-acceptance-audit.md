# 人工交付退役任务验收审计历史快照

> 本文保留较早审计时点，不代表当前进度。后续已核对 make-check-03 为浏览器阶段失败；当前事实与最终终态见 [regression-results.md](../regression-results.md) 及 [resume-final-review.md](resume-final-review.md)。下文的“仍待结束”仅描述当时状态。

状态（审计当时）：**待主会话收齐最终完整检查后定稿**。本文件只审计已有证据，不改变任务状态，不替代 `regression-results.md`。审计时间为2026-12-01（Asia/Shanghai）；读取的 `evidence-index.json` 生成时间为 `2026-11-30T18:11:32.631917+00:00`。随后结束的 Views 定向回归已直接核对命令回执与日志。

## 证据口径与当前结论

已读取 PRD/regression矩阵、`regression-results.md`、三份 `implementation-{human,runtime,frontend}.md`、已完成命令索引及本次最后构建/测试回执。R01–R20均已有相应层级的业务证据；不能据此宣称全仓最终门禁已经完成。主会话的 `make-check-03` 全量Go race仍需结束回执，且必须结合它启动之后的最后定向回归解释源码覆盖。

最后两组失败已各有对应通过，原失败不删除：

- `e2e-final-human-journeys-04` 为13 PASS/1 FAIL/0 SKIP；唯一知识历史源场景经 `e2e-final-knowledge-06` 1 PASS/0 FAIL/0 SKIP通过，合计14个唯一场景具有通过证据。不能写成 journeys04 本身全绿。
- `e2e-final-admin-password-01` 为4 PASS/1 FAIL/0 SKIP；Web管理员同源探针受任务环境旧代理端口影响，修正私有环境后 `e2e-final-admin-web-02` 1 PASS/0 FAIL/0 SKIP通过，合计5个唯一场景具有通过证据。没有修改产品代理逻辑。
- `ts-collaboration-final-01` 已结束：106文件、1481测试全部通过，exit0。`views-collaboration-final-01` 已结束：33文件、377测试全部通过，exit0。后者的回执尚未进入所读取版本的索引，但独立JSON/log齐全。

每个命令的 `.json`/`.log` 在 `.context/collaboration-human-delivery/`；frontend定向证据另在其 `frontend/` 子目录。Go具名数量包含父项和子项，交叠运行不可相加为唯一用例数。Playwright以下均指实际执行而非收集。构建、类型检查与静态扫描不代替业务测试。

数据库由任务wrapper核实名称/地址/端口，迁移使用独占schema。普通Agent、daemon、知识模型为确定性替身；未调用用户安装的真实AI CLI或商业模型。最终 production Web 构建ID为 `uFlo7uPwjw49Fx2FXzV4d`；Desktop使用真实Electron及本checkout的renderer/preload，来源见 `browser-provenance-password-final04.json`。真实Electron受控Main harness不等于已安装完整生产Main或安装器。

## 用户九项范围核对

| 用户范围 | 实际实现/证据 | 审计判断 |
| --- | --- | --- |
| 1. 完整删除模式、资源、授权、指令、控制台、后台派发续作及管理员重开 | Core/Views删除清单与最终单测；handler/router永久410矩阵；runtime机器新输出/启动拒绝；管理员最后Web/Desktop旅程 | 有跨层证据，不是仅隐藏界面 |
| 2. 不保留高级开关或历史继续运行例外 | 890永久false CHECK；原grant撤销；旧enabled配置/Claim/Permit/普通task旁路拒绝；旧机器接口只允许原回执和终止证明 | 有证据；旧字段只保留兼容/来源/收尾，不授予新启动权 |
| 3. 不新增工作台、副本、授权体系、策略引擎 | 三lane实施差异与最终删除审计；复用原人工工作流、幂等、权限及终止记录 | 静态范围审查符合；这类“未新增”结论不是单个测试可证明 |
| 4. 保留人的完整交付链 | Web/Electron完整detail旅程、password人工作流、信息/恢复22子场景、参与者/附件/资料/回执矩阵 | 有实际交互和事务层证据 |
| 5. 人的权限/生命周期脱离AI队列，保留人工event sequence | access/service918项race；来源成员null epoch红绿回归及实际POST；admin解析/快照红绿与真实继任；890 event_seq42保留 | 已覆盖已发现的实际耦合点；不因queue关闭或终止未知阻止人工交付 |
| 6. 删除协作专属受管阶段要求，保留普通项目/子任务 | human stage/M1矩阵；project-move22项race，普通项目删除/来源约束；普通idle/reclaim7项 | 有证据；保留普通项目gate并非恢复协作专属stage执行 |
| 7. 普通Agent/Squad、描述助手、独立知识及manual排除保留 | 普通service与daemon/CLI7包；creation-description-assist组件在最终Views范围；knowledge worker/manual/retry/reaccept、显式DTO12项race、知识8个E2E | 有分层证据；真实商业模型质量未测且不在范围 |
| 8. 评论/文件/交付/历史来源保留，只保留必要终止收尾 | 890十表完整行快照；真实附件下载/历史/失权；旧run链接回落、知识源摘要与撤回；原proof和immutable ACK | 有证据；数据库快照只证明元数据，字节完整性由HTTP/Electron旅程补齐 |
| 9. 旧客户端/旧服务器/旧草稿/未知恢复/离线daemon/存量运行与旁路 | Core v1/账号服务器切换/通用completion授权补漏；旧请求router合同；不可变draft；机器race21项及macOS native89项 | 合同与当前客户端有证据；未启动旧版发布二进制组成跨版本安装环境，未盘点真实部署存量 |

## R01–R20逐项矩阵

| ID | 直接对应证据 | 当前结论与边界 |
| --- | --- | --- |
| R01 创建给他人/自己及文件 | `e2e-create-delivery-legacy-01`4P；`e2e-final-human-journeys-04`两端detail与recipient；最终Core1481/Views377 | 已通过分层验证；最终detail包含自己处理，创建无AI步骤 |
| R02 标准人工交付 | `human-final-race-04`918P；journeys04 Web/Electron两项完整创建、信息、文件、交付、退回重交、精确验收 | 已通过 |
| R03 退回、自验收、取消重开 | lifecycle/delivery/workflow；最终detail；`e2e-frontend-business-01`3P2F→02补齐2P；最终admin两端完成/取消/重开 | 已通过；重开不改保留queue/control、不创建执行 |
| R04 补充信息/转交 | password-human01成功的责任链/离线交接；`e2e-recovery-human-02`8P1F中信息2top含12子场景，恢复6top含10子场景；source-human03补齐剩余top | 已通过；不能把 recovery-human02 本身记全绿 |
| R05 人的权限 | access、人工作流race、router机器不能代验收；journeys04三个boundary；source-member Core红绿；Redis68P | 已通过；null epoch未放宽后端当前成员/账号/附件约束 |
| R06 评论/文件/上下文 | create-delivery4P；最终mentions-notifications03五项中的提及/资料恢复；密码历史文件/字节回归；handler服务权限 | 已通过；早期Web附件显示间歇失败保留，单例原样复跑通过 |
| R07 旧AI写API | retirement handler矩阵、production router refusal；admin gate测试；`retirement-service-race-final04`21P | 已通过入口/对象隐私验证；完整handler的最终结果由make-check03统一归档 |
| R08 通用/后台旁路 | enqueue/start SQL与current source锁；comment dispatch_eligible=false；service/runtime生产者删除审计；route/task negative tests | 已通过适当层级；全仓Go最终入口仍待结束 |
| R09 在途与竞态 | `retirement-service-race-final04`21P含12Claim+12Permit争用原proof；migration890六运行状态、mixed/proven group、未知reservation | 已通过；stop intent不是confirmed exit，未知容量保留 |
| R10 旧客户端/服务器解析 | Core v1、缺失marker只读、切换重验；compat-review-core-final2 169P/Views11P；通用completion create/revoke target gate；旧HTTP协议矩阵 | 已通过合同级验证；未运行旧版已发布Desktop/服务器二进制 |
| R11 原请求重放 | Core冻结payload与GET恢复；创建/上传/评论/资料丢响应E2E；机器只ACK既有不可变回执；recovery10子场景 | 已通过；拒绝不能重写旧key负载 |
| R12 离线daemon/旧token | retirement-daemon-cli-full8七包；retirement-native-macos-final89P、checker9必需项；机器原身份proof/重复确认/新输出拒绝 | macOS已通过；Linux/Windows native未执行 |
| R13 升级重启 | migration-full01 170P1S、migration-internal02 578P；human-migration-history-race02升级/重放/拒绝降级完整十表；false CHECK/旧配置拒绝 | 已通过覆盖范围；真实pg_bigm扩展项跳过，不算通过 |
| R14 旧draft/pending | 最终Core草稿/creation/comment/pending；manual可变表单转明确排除，冻结请求原样恢复；Desktop重启/账号服务器隔离 | 已通过；没有将退休pending当作人工表单锁 |
| R15 旧阶段任务 | human stage/M1、遗留stage/queue人工完成；human-project-move-green01 22P；human-dto-stage-http01含普通项目delete并发 | 已通过；ordinary M1/source规则继续有效 |
| R16 描述助手/独立知识 | 最终Views包含creation-description-assist；knowledge worker/manual恢复；DTO显式排除；journeys04知识7P+knowledge06 1P | 已通过组件/服务/知识实际交互；没有商业模型实测 |
| R17 普通工作空间AI | retirement-service-final02 3577P18RedisS；daemon/CLI七包；human-ordinary-claim01 7P；普通stage/child/M1；Redis补跑68P | 既有完整/定向证据通过；最后删代码后的全仓Go gate仍需make-check03完成 |
| R18 历史/隐私 | account-machine-legacy01 10P；password评论/历史附件字节与ACL；knowledge06原摘要/身份/链接/撤回；migration十表快照 | 已通过；不新建历史管理界面，不破坏性清空历史 |
| R19 管理/导航 | final-admin-password01 4P+admin-web02 1P；admin Core267/Views23；final-mentions-notifications03 5P；navigation02成功的workbench/records/editing | 已通过；旧queue解析bug已修并经真实两端继任/原回执恢复验证 |
| R20 Web/Desktop交互 | production journeys04两端detail、双语/窄宽/200%；account-machine10P原生深链/下载/重启/隔离；final admin宽窄/200%；native helper42P | 当前macOS受控真实Electron已通过；安装器/完整生产Main、Windows/Linux原生未执行 |

## 失败、跳过及未执行必须分别报告

### 已失败后修复并补测

- `make-check-01`、`make-check-02` 均失败，不能因最后定向测试通过而改写其退出状态。前者是fetch wrapper mock，后者捕获了当时刚加入的知识标记/通用授权v1红测试。最终入口为make-check03。
- service-final03、handler-full6因10分钟超时中断；前者还捕获了正在修改中的project stage gate红测试。较早整包通过与后续定向通过均不能单独冒充最终整包通过。
- admin queue parser、source-member comment、知识排除DTO/通用completion barrier、评论AI权限文案分别有红→绿证据。最后两项product构建已进入Web final04/Desktop final05。
- 旧run picker/href、成员通知基线、导航selector、资料原请求拦截、密码代理端口等修复后的具体通过记录保留在索引；不以删掉人体业务断言换取通过。

### 仍为失败的静态扫描

`pnpm knip` repo级退出失败：artifact snapshot引起1371 unlisted dependencies、10 unused files；Core/Views scoped仍有5个非collaboration既有unused files。必须写“失败，已分类为既有/无关项”，不能写“全部静态检查通过”。常规lint/typecheck已通过。

### 跳过与补跑

- 原service18、handler46、router Redis相关跳过已用独占Redis补跑，`redis-regressions-01`68具名P/0F/0S。不要将原运行的SKIP改为PASS，也不要继续报告这些能力从未验证。
- migration-full01 的真实pg_bigm扩展测试仍跳过。
- 非本任务强制项仍含2个opt-in I1p95、liveGitHub、triageperf、fixtureexport、无HTTP recipes及显式未实现注入500分支。真实GitHub/性能验证不从普通单测推导。
- 旧退休interactive harness已删除；普通M1BrowserFixture是为浏览器分配数据的交互服务，不是已通过业务断言。

### 未执行/外部边界

Linux/Windows native（含PowerShell验证）、已安装完整Main/安装器、真实旧版发布二进制跨版本联调、生产部署/发布及实际存量进程盘点均未执行。当前证据不覆盖这些项目。用户没有授权部署和破坏性历史清理；商业模型质量也不属于本任务。

## 最后仍需收齐的证据及具体缺口

1. **make-check03终态回执**：当前只有进行中证据。TS14328项与静态阶段已由主会话记录通过，完整Go race结束后须记录成功/失败、具体跳过和源码时点。若失败，具体失败仍需修复，不能用上述scope通过替代。
2. **索引/总表更新**：所读索引遗漏刚结束的Views final01；总表仍有“admin-web02重跑中”“knowledge06修复中”“final Core/Views在跑”等旧状态。主会话应按已有终态回执更新，而非重跑相同业务；本文件不编辑其拥有的总表。
3. **环境范围准确性**：R10是当前客户端+旧响应/旧请求合同验证，R12/R20是macOS受控原生证据。没有发现必须立刻再加一次相同Web旅程的功能缺口；Linux/Windows及已安装Main属于仍未验证的不同环境，应明确留作后续而非重复本机测试。

本轮审计未发现新的具体未修产品问题。以上是可审阅的证据草稿，**不是任务已完成、全量门禁通过或可以部署的声明**。
