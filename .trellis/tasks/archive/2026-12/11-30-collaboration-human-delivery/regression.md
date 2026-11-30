# 回归测试计划

状态：当前范围回归已完成。下表为验收范围，实际命令、通过/失败/跳过数量与外部环境缺口在 regression-results.md 登记。文档检查、测试收集和编译不计作业务回归通过。

## 1. 验证目标

证明三件事：人能完整交付；共享 AI 确实无法运行；未删除的普通 AI 与数据权限正常。

一个行为矩阵放在最合适的一层：纯草稿/解析/投影在 Core；组件验证真实按钮与接线；服务层验证事务和权限；路由层验证入口和机器凭据；E2E 只覆盖关键完整旅程及跨端接线。

## 2. 必测矩阵

| ID | 场景 | 可观察的通过条件 | 主验证层 |
| --- | --- | --- | --- |
| R01 | 创建给他人/自己，含/不含附件 | 无 AI 模式和授权步骤；创建成功；处理人、来源、字段与文件正确 | views + Web |
| R02 | 标准人工交付 | A 指定 B，B 提交，A 验收；结果/依据/文件与责任转移一致，无 AI 资源前置条件 | service + E2E |
| R03 | 退回、自验收、取消与重开 | 精确验收当前提交；退回须指定人；自验收一次完成；旧结果历史保留；重开不触发 AI | service + views |
| R04 | 补充信息与转交 | 请求/返回的对象正确，转交后原处理人失去相应写权限；真实等待补充状态不会因迁移自动解除 | service + E2E |
| R05 | 人的权限边界 | 发起人/处理人/参与者/仅来源成员/无权限者/机器身份分别维持原有人工权限；不依赖 control_ai=true | access/service |
| R06 | 评论、附件、上下文 | 人员与全体提及正常，普通评论一次发送；文件仍私有直到提交；有效人员可按原范围编辑上下文，移除人员后不可写 | core + handler |
| R07 | 旧 AI 写 API | mode/register/offer/adopt/consent/switch/resume/AI preview/command/admin open_execution 全部拒绝，无执行副作用；拒绝不泄漏无权任务 | handler/router |
| R08 | 通用旁路与后台 | 普通 issue/task API、状态/分配、批量、评论事件、恢复扫描、父子续作都不能给协作任务生成新 AI 工作 | service/router |
| R09 | 在途退役与竞态 | waiting 不再派发；prepared/claimed/permitted 不得取得新启动权；锁内证明从未获准启动的运行可原子结算并释放；running 请求停止；曾获 permit/终止未知保持容量占用直到有效证明；停止与 claim/permit 并发不产生新授权；proof 结算不返还 waiting、不派生唤醒 | service + fake daemon，关键用例 race |
| R10 | 旧客户端和解析 | 新客户端可读精简/旧响应；新客户端连未声明人工交付合同的旧服务器只读、草稿保留，切换服务器重验；旧 Desktop 可继续人的查看/讨论/交付（包括旧纯人工 preview/空 AI 协议字段）；旧创建合法废弃字段不重开 AI；删除字段不致整条任务 parse 失败 | core + router + 客户端合同 |
| R11 | 原请求重放 | 已提交原结果只返回原结果；未知创建/评论不改写同 key 负载；执行操作恢复不产生新执行；机器回调不新增业务输出 | core + service |
| R12 | 离线 daemon/旧 token | 断线再连读取原 ledger 并只按原身份收尾，不领取新工作；过期/退休凭据不能新增评论、文件、报告或上下文；重复终止确认幂等；旧 CLI 环境不回退普通凭据 | handler + fake daemon/CLI |
| R13 | 升级与重启 | 有/无共享执行历史的数据库都可升级；任务和业务历史不丢；重启/旧配置 enabled=true/旧授权仍不能启动共享 AI | migration + 集成 |
| R14 | 旧草稿与 pending | 有 aiPolicy/AI 目标/testSubject 的草稿保留正文附件，去除执行意图且不自动发送；旧 manual 草稿首次提交保留知识排除；退休 pending 不锁死人工表单；账号切换不串数据 | core，组件单个代表场景 |
| R15 | 旧阶段任务 | 原启用 stage policy 的协作任务可人工提交/验收，无 QA run 报告、执行成功前置；现有等待信息和等待验收仍正确 | service + E2E |
| R16 | 描述助手与知识 | 描述辅助不依赖共享资源；正式验收后独立知识按项目策略处理；历史 manual、升级前草稿及旧客户端首次 manual 创建仍排除，不追补、重试或重开隐式启用 | owning service/core |
| R17 | 普通工作空间 AI | 普通 Agent/Squad 分配、评论触发、daemon 领取/停止、普通项目阶段/制品约束正常；协作子任务完成仍可通知普通父级 | 原有普通测试 + 集成 |
| R18 | 历史与隐私 | 旧 AI 输出中的评论/文件/交付保留原始来源；旧运行链接安全回到任务/活动；撤销参与后旧链接/通知/附件不扩大访问 | core + handler + E2E |
| R19 | 管理后台与导航 | 无 AI 重开开关；创建开关、停用账号交接、来源与账号页导航、协作通知继续工作 | views + E2E |
| R20 | Web/Desktop 真实交互 | 中文/英文关键文案，无遗留授权错误；键盘可创建/交付；弹窗窄宽度/200%缩放不溢出；Desktop 深链、账号隔离、文件下载、重启草稿恢复正常 | production Web + Electron |

R05 的权限表应由服务层统一覆盖；DOM 测试只验证对应 capability 按钮接线，不重复完整角色组合。R09/R12 使用测试创建的进程/可执行文件与确定性输出，不使用用户安装的 AI CLI。

## 3. 现有用例的处置

### 保留并调整

- `packages/views/collaboration/creation-form.test.tsx`、`workflow.test.tsx`、`delivery-panel.test.tsx`、`information-workflow.test.tsx`、`collaboration-detail.test.tsx`、`comment-composer.test.tsx`、`memory-panel.test.tsx`。
- Core 创建、delivery、presentation、draft、pending、comment、schema 与 notifications 测试。
- `server/internal/service/collaboration_delivery_test.go`、`collaboration_lifecycle_test.go` 及人的 information/workflow/permission 回归；对应 handler 和普通来源任务边界测试。
- 独立 knowledge 自动整理、人工候选和有效性测试：重写对活跃模式的依赖，新增保留旧 manual 意图的迁移测试。
- 管理员创建 gate、账号停用交接、workspace/source、普通任务 Agent/Squad 的原有验证。

### 删除或改为退役用例

- 共享资源授权、offer/adopt、switch、共享命令、Resume、host/squad 协作执行的正向业务测试和 fixtures。
- 协作阶段 AI 测试准入与依赖 run 的成功验收流程，改成人工完成和拒绝旧入口。
- 共享 AI runtime 实现被删除后，对应 native test gate 同步调整；普通 Provider/daemon 仍用原有平台测试保护。
- 混合 E2E 文件只删除退休场景，保留人的评论、文件、交接、验收用例，不通过整文件删除或新增 skip 逃避回归。

新增测试名在实现时登记，不把本计划中 R 编号伪称为仓库里已存在的 test 函数。

## 4. 关键端到端旅程

1. **A → B → A**：从创建到文件共享、讨论、B 提交、A 退回、B 再交付、A 验收。期间不配置任何 AI/运行环境，页面也没有这类入口。
2. **A → B → C**：补充信息、返回信息、转交，列表“当前处理”和通知随责任变化；移除人员后访问立即收回。
3. **自己处理**：创建给自己、记录结果并完成；无自转交、无等待 AI 停止步骤。
4. **升级旧任务**：旧 assisted/manual、旧受管阶段、曾有 AI 输出、未知请求和历史深链分别升级；人的任务可完成，AI 不再启动，业务证据保留。
5. **Desktop 重启**：真实 Electron 里打开协作任务，恢复草稿与未知人工操作，提交结果并下载文件，切换账号验证隔离。
6. **普通 AI 隔离**：同一测试环境中的普通工作空间任务仍由 fake agent 完成；协作任务不能通过普通入口获执行，普通父级接收协作子任务完成通知。

优先复用并调整这些现有套件：

```text
e2e/collaboration-creation-default.spec.ts
e2e/collaboration-delivery-web.spec.ts
e2e/collaboration-detail-journey.spec.ts
e2e/collaboration-offline-handoff.spec.ts
e2e/collaboration-handoff-chain-web.spec.ts
e2e/collaboration-handoff-chain-desktop.spec.ts
e2e/collaboration-information-recovery.spec.ts
e2e/collaboration-offline-result-notifications.spec.ts
e2e/collaboration-notifications-page.spec.ts
e2e/collaboration-source-surface.spec.ts
e2e/collaboration-machine-boundary.spec.ts
e2e/collaboration-account-desktop.spec.ts
e2e/admin-collaboration-switches.spec.ts
```

测试环境准备完成后，可先执行已改造的最小人工链路：

```sh
pnpm exec playwright test e2e/collaboration-creation-default.spec.ts e2e/collaboration-delivery-web.spec.ts e2e/collaboration-detail-journey.spec.ts
pnpm exec playwright test e2e/collaboration-handoff-chain-desktop.spec.ts e2e/collaboration-account-desktop.spec.ts
```

实施中已按本计划修改旧共享 AI 断言或 fixtures，并完成其余受影响 E2E；上述两行保留为迭代示例，不代表全部验证。

## 5. 环境和证据

- DB-backed Go 测试使用明确登记的测试数据库，service/handler/router 不并发污染同一库；SQL migration 测试同时覆盖全新安装和旧数据升级。
- Web 使用 production build/start；cold compile 的 dev server 不作最终 E2E 证据。
- Desktop 需要本 checkout 的构建、真实 Electron 操作；浏览器模拟不能代替原生深链、存储、文件验证。
- 记录源码版本/变更状态、测试命令、命名用例数量、通过/失败/跳过、环境身份；不在报告中保存凭据。
- 不要求真实商业模型调用：本次要证明删除与隔离，知识模型和普通 agent 使用原有确定性替身即可。真实模型质量不属于本次验收。
- 执行命令、完整检查入口与隔离规范见 `implement.md`，最终记录填写在实施时新建的测试结果文件中。

## 6. 完成门槛

- [x] R01–R20 每项都有具体测试/人工证据，或准确标记外部环境缺口；必需场景未测不能标记整项完成。
- [x] 无共享 AI 产品入口、可重开的配置或可新增执行的接口/后台路径。
- [x] 没有因删除 AI 权限、session 或阶段报告导致人工交付不可用。
- [x] 新旧任务和旧草稿保留业务内容，未发生未授权调用、隐式重放或历史数据清空。
- [x] 普通 AI、独立知识、来源隐私与跨端行为通过对应回归。
- [x] lint、typecheck、静态检查、受影响 TS/Go 与完整仓库检查结果已阅读并记录；不能用“测试计划已写”替代“测试已运行”。
