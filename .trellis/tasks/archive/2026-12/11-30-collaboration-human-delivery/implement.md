# 研发步骤

状态：completed。用户批准的实施、回归与独立审查已完成；实际证据、失败后修复复验和外部环境缺口见 regression-results.md。

## 0. 工作原则

- 以删除共享 AI 功能为目标，不将其改名、折叠、转移到高级入口。
- 不新增依赖、个人 AI 工作台、通用策略引擎、报告系统或替代授权流程。
- 先保护人的行为与权限，再删执行链；每步有可验证结果。
- 所有步骤属于同一项交付。前端和后端可以按明确文件归属并行，但退役契约、权限拆分、数据库调整有顺序依赖。
- 清理测试按行为归属层安排，不重复在各层复制同一权限矩阵。

## 1. 固定边界与回归基线

- [x] 读取 `prd.md`、`design.md`、`regression.md` 和 `research/`，核对当前代码相对调研时的变动。
- [x] 将文件/符号归为：共享执行删除、人的业务保留、普通 AI 保留、兼容与存量收尾。特别核查 stage、knowledge、memory、source bridge。
- [x] 用当前测试锁住人的创建→转交/补充→交付→验收，以及无授权访问拒绝；不足部分补有业务意义的回归。
- [x] 为后端封闭执行、旧客户端、草稿迁移、阶段无死锁和普通 AI 隔离编写失败测试，见 R01–R20。
- [x] 只读盘点目标部署存量运行和授权；没有部署访问时，在实施环境以全部状态 fixture 验证，发布前补真实盘点，不凭空声称无存量。
- [x] 固定兼容请求/响应形状、退役错误与运行收尾规则，供前后端共同使用。
- [x] 给 creation-options/详情提供不可配置的人工交付合同标记；新客户端在缺失该合同的旧服务器只读并保留草稿，避免新界面提交到旧共享执行语义。

产出：受保护的人工基线、明确删除清单、兼容合同。不能先批量删除整个 collaboration 目录。

## 2. 拆开人的权限与 AI 依赖

- [x] 将 workflow、delivery、memory、information、admin 等借用 `ControlAI`/`ChangeAIPolicy` 的人的判定改为现有有效参与者/发起人/当前处理人判定。
- [x] 解除人工事务对 channel/target/grant 与运行状态的准入依赖，保留人工版本锁、幂等回执与附件事务。
- [x] 停止给新协作任务创建无业务必要的执行配置；保留 `collaboration_session` 承载的人工 event_seq/读取所需记录，去掉其执行用途，不直接删表或另建事件存储。
- [x] 删除协作专属受管阶段流程的 prepare/final/preview 等校验；确认 QA 报告、运行成功事实不再阻塞人工交付。
- [x] 旧 blocked/等待补充/等待验收任务按真实业务事实继续，不强制改为 done，不抹掉当前结果。
- [x] 独立知识 worker 改用正式验收/生命周期事实，保留旧 manual 排除意图和已有项目策略。

验证：R02–R06、R14–R17。权限重写不允许扩大普通来源成员为任务控制者。

## 3. 后端封闭共享执行与退役存量

- [x] 删除或永久拒绝 mode/resource/offer/consent/switch/resume/AI command 与 stage-test 投递写入口。
- [x] 从管理员部署控制移除 open_execution，保留创建开关。
- [x] 阻止普通 issue/task API、评论触发、调度恢复、子任务唤醒、旧 CLI/daemon 旁路派发协作任务。
- [x] 保留普通执行的 SQL `lock_issue_execution`、来源内容和机器权限隔离；带旧 collaboration env/token 的 CLI 明确拒绝，不回退为普通用户凭据。
- [x] 复用现有 Stop/撤销逻辑处理待派发和在途工作，禁止新 Claim/Permit/续作；只保留必要原结果查询及终止确认。
- [x] 旧机器凭据不得新增评论/文件/上下文/报告等业务输出；重放已提交原请求只返回原结果，不重做写入。
- [x] 前向迁移只保留需要的历史数据；调整废弃字段默认值/nullability、停止状态与授权有效性；生成 sqlc。
- [x] 老创建请求废弃字段可被安全接收；新创建不产生 AI 任务模式。所有失败回应都保持原有对象访问边界。
- [x] 增加并发测试证明退役与 command/claim/permit/retry 竞争时没有新的执行授权；保留已有运行真实终止状态。
- [x] 结算/终止证明不会把输入送回 waiting 或触发小队唤醒；保留未确认运行的容量占用和旧 daemon ledger 收尾，不能用清空 ledger 或提前释放 reservation 代替终止证明。

验证：R07–R13、R18。单纯把默认值改为 manual 或把部署 enabled 设为 false 不算完成。

## 4. 精简 Core 与共享界面

- [x] 创建页删除模式控件、提示、提交字段；保留描述辅助与现有常用字段。
- [x] 详情删除 AI 操作与控制台、资源/配置面板、协作专属受管阶段面板；保持人的主要操作与资料。
- [x] 评论只支持人的讨论/提及，删除 AI 目标、影响预览、testSubject；正常评论一次发送。
- [x] 迁移创建和评论草稿：保留正文/附件/接收人；原结果未知时先恢复原请求，不能改写原 key 负载。
- [x] 旧 manual 创建草稿/旧客户端首次提交仍保留知识整理排除意图；兼容标记不能变成新的任务模式或设置。
- [x] 清理退休 pending domain，防止旧资源/执行请求锁死人的表单。
- [x] 删除对应 API、schema、hook、query key、缓存更新、export 和本地化 key；精简详情解析，保持 API 漂移防御。
- [x] 改管理员设置与旧操作恢复：没有 AI 重开入口，不影响创建开关和其他管理。
- [x] 旧运行深链、通知、来源任务入口回到保留的任务/活动；没有自动启动或无穷错误循环。
- [x] Web/Desktop 共用实现；实测桌面账号页、深链、文件和草稿恢复。Mobile 不新增功能，仅修复确实受影响的类型/构建。

验证：R01–R06、R10、R14–R20。界面没有“功能已删但仍要求授权”的残余文案。

## 5. 删除运行代码并同步产品说明

- [x] 存量收尾条件满足后，删除协作专属 scheduler/preparation/runner/host poller/CLI 执行代码及未使用协议。先确认普通 Provider/daemon/CLI 消费者。
- [x] 保留必要历史只读、边界拒绝和终止收尾；每个保留点写明原因与退役条件，禁止保留能重新执行的全套实现。
- [x] 删除共享 AI 正向场景的专项测试与 fixture，替换为拒绝/退役测试；混合套件拆保留的人类用例，不能整文件删除。
- [x] 调整 `.github/workflows/ci.yml` 的 native job、依赖和测试清单；保留普通本机执行验证。
- [x] 更新协作中英文文档、独立知识说明、管理员说明、CLI 帮助、内置 skill 和 references source map、离线升级说明。
- [x] 更新相关 Trellis specs，将旧共享 AI 契约明确标记为历史/移除，避免后续 agent 按旧规范恢复功能。
- [x] 在关联待办中说明共享 AI 验收分支被本需求取代；历史验证结果原样保留，独立知识/普通 AI 范围不被整体取消。

## 6. 回归与交付

- [x] 按 `regression.md` 完成 TS、Go、迁移、生产 Web、真实 Electron 和旧客户端回归。
- [x] 运行 lint、typecheck、静态分析与完整仓库检查；区分 pass/fail/skip/not-run。
- [x] 运行删除清单审计：残留每个关键词要么属于独立能力、历史/拒绝兼容，要么继续删除；不用简单全仓“零 AI”做标准。
- [x] 验证新旧数据都可人工完成，且重启服务/daemon/旧客户端不能重新派发协作 AI。
- [x] 交付说明列出变更文件、删去的能力、保留边界、存量处理和验证证据。

## 检查命令与执行前提

窄范围迭代可使用以下真实入口，实际选择只覆盖仍存在的测试文件：

```sh
pnpm --filter @multica/core exec vitest run collaboration admin
pnpm --filter @multica/views exec vitest run collaboration admin
pnpm typecheck
pnpm lint
pnpm knip
go -C server build ./...
go -C server vet ./...
```

有数据库的 Go 套件须先按 `.trellis/spec/server/database-test-isolation.md` 分配并核实测试数据库；命令的环境来自记录好的隔离配置，不能直接使用开发业务库。包之间不共享并发可写 fixtures：

```sh
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./internal/service -run 'Collaboration|Knowledge' -count=1 -timeout=40m
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./internal/handler -run 'Collaboration|Knowledge' -count=1 -timeout=40m
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./cmd/server -run 'Collaboration' -count=1 -timeout=40m
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./internal/daemon ./internal/cli -count=1 -timeout=40m
bash scripts/go-test-with-agent-cli-guard.sh -- go -C server test ./cmd/multica -count=1 -timeout=40m
```

每条数据库命令执行前分别核对所属数据库；上述清单不是允许多个包占用同一业务库的授权。新的 retirement/migration 测试按实施后的确切名称补入 `regression.md`，不预先伪造已存在测试。

最终检查使用仓库入口 `make check ENV_FILE=<任务的私有配置路径>`，执行前核对 `scripts/check.sh` 是否覆盖变更后保留的套件。production Web 与 Desktop 必须来自当前构建；完整检查已包含的 lint/typecheck/test 不重复运行。`pnpm knip` 若发现既有噪声，记录基线并核对本次新增未使用项，不扩大成全仓清理。

Playwright 使用已启动的隔离 production 环境，具体场景见 `regression.md`。普通 CI 不运行用户安装的真实 agent CLI，不为证明“能力已删除”调用商业模型。

## 风险与回退检查点

| 检查点 | 未满足时的动作 |
| --- | --- |
| 人工基线/权限拆分失败 | 先修复，不能继续把 AI capability 统一置 false |
| 阶段依赖尚存 | 排查 prepare 与最终事务校验，不能靠 UI 绕过或伪造成功报告 |
| 无法证明在途运行结束 | 保留终止未知事实与最小收尾协议，不先删终止处理或宣称全部停止 |
| 旧客户端无法人工操作 | 修正 API 边界投影；不恢复旧执行路径 |
| 普通 AI 被误删 | 收窄删除范围，按消费者恢复普通功能并回归 |
| 回退会重新启用共享 AI | 禁止直接降级，选择保持停用的修复版本；不恢复授权 |

当前实施与回归已完成。完整入口原失败、后续全量浏览器及定向复验分别记录；未把编译、测试收集、skip或旧规划当作业务通过。安装器、其他OS与已发布旧二进制等外部缺口保留于结果报告。
