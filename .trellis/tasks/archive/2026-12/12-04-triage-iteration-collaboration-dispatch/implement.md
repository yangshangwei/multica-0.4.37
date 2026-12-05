# 实施顺序与验收计划

Status: in_progress. D1/D2 和 W1–W4 已明确获批。首轮实现及部分验收已完成；当前执行 `docs/plans/2026-12-04-collaboration-dispatch-completion.md`。下文规划时的“未来/尚未运行”描述保留为原始验收要求，最新结果以 research/completion-verification.md 为准。

2026-12-04 最终准备复核已补入 `implementation-readiness.md` 和 `api-wire-contract.md`。V01–V17 保留，新增 V18–V24 均待产品实施验证；既有 70 项原型断言不变。

## Dependencies and ownership

| Work package | Owns | Depends on | Deliverable |
| --- | --- | --- | --- |
| W0 契约收敛 | PRD、design、API/整单共享与准入矩阵 | D1/D2 已确认；本轮最终方案复核 | 可复核的最终方案与 AC 映射 |
| W1 后端转换 | 独立发起人及迁移、服务/handler、文件准备、SQL、事务测试 | W0 整体批准 | 同一 Issue 的原子转换、分拣接纳协调、原结果恢复 |
| W2 Core 合同 | API/schema、Query、草稿与能力协商、单元测试 | W0 最终 wire contract；联调依赖 W1 | 客户端转换与恢复能力 |
| W3 共用表单与入口 | views 中协作/分拣/任务/迭代入口与组件测试 | W2；完整联调依赖 W1 | 三入口共享流程、迭代预填、可用性与错误呈现 |
| W4 集成验收与说明 | Web/Desktop 验收、用户文档与 spec 同步 | W1–W3 | 原任务身份、资料权限、正式交付的完整证据 |

同一正式任务管理上述工作包；其共同准入、身份、内容和并发合同必须一起验收，不为每个按钮独立建任务。实施时 W1 与 W2 可在 `api-contract.md` + `api-wire-contract.md` 冻结并获批准后独立推进，先将共同成功/拒绝/未决/absent 样例固定为实现测试 fixture；W3 不抢改 W2 的公共类型。每个子代理仅写明确分配的文件；最终集成与验收由主会话负责。

W1 内部顺序：先完成 initiator 单一权威与旧协作回填，再完成受保护附件分批准备、普通旧写入执行隔离和统一转换 owner，最后组合分拣接纳。身份切换未验收时不开放转换；附件/执行两条有明确独立文件所有权后可并行，迁移序号由主会话统一分配。

W1 首先列出实际 writer/锁序表（来源成员/账号/设置/目录/迭代/issue/operation/preparation/draft），复用既有 owner 的取得顺序；覆盖普通评论/附件、retry/回调、private-work 建立与清理。不得把协议中的概念列表当作已证明无死锁的锁序。转换保留 draft 防旁路、advance 恢复服务注册和精确 wire 样例也是 W1/W2 联调前的完成门。

获批后的启动准备：重新核对 `dependency-inventory.json` 与当前 HEAD/dirty 状态；按 `implementation-readiness.md` 将确需依赖的未提交成果连同测试、迁移和生成代码形成可核对的基线，再创建/使用独立工作树。不能从裸 HEAD 开始后忽略当前成果，也不能把清单当作自动复制全部改动的授权。复制到独立基线时保留源工作树；混合文件先按 diff 拆分并核对依赖。task.json 的现有任务身份不变。

## Ordered checklist

- [x] 获得建任务与进入规划授权，建立 planning 任务。
- [x] 保存三个入口、已有能力、需求编号与初步验收条件。
- [x] 完成历史内容、执行与迭代边界研究，记录建议和源码依据。
- [x] 获得 D1 的资料共享选择：整单共享；更新需求、对应设计和验收范围。
- [x] 获得 D2：本次派发人发起并验收，原创建人保留历史署名；保留机器投递覆盖，原负责人无自动新参与权。
- [x] 编写 `api-contract.md`，明确预览、完整文件准备、原结果恢复、幂等、错误码、版本协商与资料合同，供最终复核。
- [x] 完成 PRD 收敛重写，D1/D2 不再作为未决项；首期边界和角色语义列入最终复核。
- [x] 已完成 UI 草稿前的 implement/check manifests 与文档校验（历史记录，不代表后续 UI 一致性通过）。
- [x] 按 C1–C6 / G1–G5 修订 PRD、设计和接口合同，补充下列命名验证场景。
- [x] 完成本轮修订原型的逐场景检查及整体验证记录（70项原型断言，不含产品测试）；结论以 `consistency-audit.md` 的本轮记录为准。
- [x] 完成 W1–W4 最终准备审查；补精确 wire、崩溃恢复 owner、转换 draft 保留、账号往返恢复、验收环境与未提交依赖清单。
- [x] 已取得本版整体实施批准并运行 `task.py start`；本轮恢复原任务。
- [x] 已在独立工作树首轮实施；继续完成身份、权限、事务边界及完整入口验收。
- [ ] W1：完成独立 initiator 迁移、统一授权/投影与旧回执回归；以派发人≠原作者、Agent 原作者、禁用原作者、自验收覆盖业务角色。
- [ ] W1：实现 0/1/32/33/多批附件准备、原作者映射、受控对象读取、全部 draft 一次绑定和取消/未知提交清理；任何失败不能部分共享。
- [ ] W1：用服务层回归测试保护原位转换、失败回滚、权限竞争、执行竞争、迭代并发；包含历史终态执行、延迟事件、private-work 与旧客户端写入；实现确定结果与单次通知。
- [ ] W2：严格 kind 判别 schema、跨 kind 唯一原请求恢复、发送前持久化、独立于视图开关的操作状态和缓存失效；覆盖身份不匹配、畸形响应、准备创建/advance/cancel 恢复及旧服务器。
- [ ] W3：共用表单、完整接纳字段和不安排迭代、完整资料/变化复核、普通任务菜单/详情、迭代新建与转派入口；关闭/Esc 一致，恢复分支明确，self/归属/账号表达正确；保留用户草稿，不重复创建。
- [ ] W4：生产 Web 与真实 Electron 端到端验收；更新用户文档、相关 specs 与内置 skill 行为说明（如被影响）。
- [x] 已记录验证结果、未覆盖项及回退范围，并按依赖基线/本任务实现分组提交。

## Verification plan

以下命令属于未来实施验证；本轮不运行产品测试。

```sh
pnpm --filter @multica/core typecheck
pnpm --filter @multica/views typecheck
pnpm --filter @multica/core lint
pnpm --filter @multica/views lint
pnpm --filter @multica/core test
pnpm --filter @multica/views test
```

迭代时只选本次改动相关测试文件；最终运行上述受影响包检查。Go 的 handler/service/migrations 各包需要独立的一次性测试数据库，先按 `.trellis/spec/server/database-test-isolation.md` 和 `verification-environment.md` 分配精确包/测试权限，再执行目标 `go test` 和 `go vet`；不能让代理沿用工作数据库。

计划新增的规范测试位置（尚不存在，实施后才可运行）：service `collaboration_conversion_test.go` / `collaboration_conversion_race_test.go` / `collaboration_conversion_preparation_test.go` / `collaboration_initiator_test.go`；handler `collaboration_conversion_test.go`；migration `migrate_collaboration_initiator_test.go`；core `collaboration/conversion.test.ts` / `conversion-schema.test.ts`；views `collaboration/conversion-form.test.tsx`。沿用既有 fixture、原始回执和真实两向锁竞争写法，避免仅靠 mock 证明事务安全。

完整入口使用 `make check ENV_FILE=<已核验的私有配置路径>`。必须使用生产 Web、真实 Electron 与任务拥有的隔离环境；遵循仓库的 Go 数据库分配与运行证据规则。该占位路径不能直接执行。计划新增 `e2e/collaboration-conversion.spec.ts`，同时复用已有迭代/分拣/来源页面/正式交付验收；最终记录实际命令、运行身份和 Web/真实 Electron 结果，不以收集成功代替运行通过。

| 环境 / owner | 必需证据 | 限制与通过门 |
| --- | --- | --- |
| W1 独立 package 数据库 | 迁移旧/异常数据、事务两向竞争、对象故障注入、事件与通知去重 | 每包独立可丢弃 DB；回填异常可诊断并阻止开放能力，原事件/回执字节不变 |
| W2/W3 受影响包 | wire 共用 fixture、超过 JS 安全整数版本、未知请求持久化/身份往返、组件关键绑定 | 不以模拟状态证明真实权限；两种 locale、键盘/焦点/窄窗按现有规范 |
| W4 默认 make check | 构建、lint/typecheck/test、生产 Web 与真实 Electron fixture 适用用例 | 当前脚本强制 legacy auth、关闭平台管理；不能将 password/admin 场景 skip 算通过 |
| W4 任务专用认证环境 | 人类登录、来源撤权/禁用、派发人≠作者、外部接收人、自验收及补充信息/交付；管理合同受影响项 | 以任务隔离的 password/admin 配置运行需要该模式的用例；每项绑定真实账号/来源/产物，禁止修改共享部署 |
| W4 兼容隔离环境 | 新客户端→旧服务器，固定旧客户端→新服务器；新入口缺失回退、转换后旧普通写入拒绝、旧回执读取 | 固定基线版本、产物 hash、能力清单；旧服务器只能连自己的旧库，禁止连接已转换库；不能用当前代码 mock 冒充旧产物 |

所有必需场景记录 `pass/fail/skip/not_run`、命令、源码及产物指纹、API/Web/Electron 进程与任务环境、测试名称和结果路径。skip/not_run 不满足 W4；缺可用旧产物或真实 Electron 时明确保留该阻塞，不以原型或浏览器 renderer 替代。涉及普通执行历史只用 fixture/fake executable，不访问真实 Agent 账号。

| Test family | Proves | AC |
| --- | --- | --- |
| Triage atomic conversion | 待审 -> 接纳+协作一次提交；故障时仍待审 | AC1、AC6 |
| Existing issue identity | ID/编号/链接/项目/当前迭代与承诺不变；计数不增长 | AC2 |
| New collaboration in iteration | 本期预填、取消、旧草稿、版本变化 | AC3 |
| Human lifecycle and initiator | 派发人≠原作者、Agent 创建、原作者失效、旧协作迁移、自验收；接收/转交/信息/提交/验收与知识/管理员权限统一 | AC4 |
| Content and authorization | 整单预览确认、原描述/评论/附件完整共享、准备失败与资料变化；历史作者与文件；撤权和排除资料边界 | AC5 |
| Races and recovery | 双击、丢响应、撤权/删任务/终止/编辑与转换竞争；读恢复不写 | AC6 |
| Execution boundary | active/deferred/内容来源执行/private-work 阻塞；终态历史可保留；旧回调/重试/延迟事件不能借转换越权 | AC7 |
| Platform and compatibility | Web/真实 Desktop；旧服务/旧客户端；来源 URL 重新分类 | AC8 |

## Named regression scenarios from the consistency audit

以下全部是未来产品验证要求，未在本轮运行。原型可以检查动作和文案，但不可替代下表列出的服务端、core 或真实平台证据。纯状态/解析矩阵以 core 为规范层；views 只保留关键绑定、可访问性和命名回归，不把同一完整矩阵重复挂载到组件。

| ID / audit | 场景与预期 | 规范验证层 / 工作包 | AC |
| --- | --- | --- | --- |
| V01 / C1 | commit 响应未知后按钮关闭、Esc、刷新及从另一个入口重开同任务，仍关联原 key/冻结载荷，仅查原结果，不能新派发 | core 恢复状态 W2；views 重开绑定 W3 | AC6 |
| V02 / C2 | 提交中按钮“关闭”与 Esc 都只隐藏；成功回执后台落定，不强制重开，重开显示完成；关闭不撤销回调或清理请求 | core W2；views 两条命名回归 W3 | AC6 |
| V03 / C2 | 仅未提交且无未知准备操作时可“取消未提交准备”；取消回执丢失先查 cancel；已消费/与 commit 竞争不能清理文件 | service 并发 W1；core W2；views 控件 W3 | AC5、AC6 |
| V04 / C3 | 派给自己时确认区与成功页均为自己处理、记录结果及正式自验收；派给他人才显示对方提交后由你验收 | views W3；W4 真实自验收 | AC4 |
| V05 / C4、G1 | 分拣本次加入迭代、分拣不安排迭代、普通转换保留已有迭代、普通转换保留空迭代四分支；文案与实际加入/保留事实一致 | service 事实 W1；views 文案 W3 | AC1、AC2 |
| V06 / C5 | 候选仅 name/user_id/avatar_url/external；外部人标记正确，无对方空间字段时不合成空间名；归属仍是来源空间 | core schema W2；views W3 | AC8 |
| V07 / C6 | 同 actor/source/issue/key：advance 后 cancel、换 preparation、换载荷均冲突；精确重放只得到原结果；并发不同 kind 只有一个取得 key | service/handler 唯一键与并发 W1 | AC6 |
| V08 / C6 | 通用 GET 返回原 kind；typed GET 指错 kind/preparation 为 identity mismatch；错误 actor/source/issue/kind/preparation、畸形回执不被接纳为成功/拒绝/absent | handler W1；core schema W2 | AC6 |
| V09 / G1 | 状态目录、必填优先级、项目/标签资格、日期顺序、迭代版本校验；不安排时无孤立版本；错误保留输入；普通接纳不打开协作面板 | service/handler W1；views W3 | AC1、AC8 |
| V10 / G2 | 完整正文、全部带作者/时间的历史评论、文件及合法子任务摘要可查看；分页同快照；0/1/32/33/多批附件均完整，单批 ready 不解锁 | service 完整清单/绑定 W1；core 分页 W2；views 预览 W3 | AC5 |
| V11 / G2 | 描述、评论、附件、披露摘要各自变化：清除旧确认、显示变化摘要与完整新内容，保留处理人/接纳字段，重新准备和确认后方可提交 | service 快照 W1；core W2；views 变化复核 W3 | AC5、AC6 |
| V12 / G3 | 查询 202/incomplete 继续锁定；持久 rejected 保留输入可修正后新 key；严格 not-found/absent 仅显式原 key/原载荷继续；普通 404/403/503/坏 JSON 仍未知 | handler W1；core 结果分类 W2；views 各分支 W3 | AC6 |
| V13 / G3 | 准备创建丢响应可按原 key 取回身份；advance 丢响应查询该批；进度改变不替代原回执；恢复不重复制已有项 | service W1；core W2；views 恢复入口 W3 | AC5、AC6 |
| V14 / G3 | 来源失权时撤下内容，仍可查本人的无内容回执；他人结果不可区分于不存在，账号/服务器切换不写错缓存；恢复权限需重新校验 | handler 权限 W1；core W2；views W3 | AC5、AC6 |
| V15 / G4 | 旧服务缺能力保留普通接纳/编辑；已有协作进入转交；接收人失效保留输入重选；终态、活动/deferred/在途执行、私有关联均有不可派发状态，私有关联不泄露身份 | service W1；core 能力 W2；views W3 | AC7、AC8 |
| V16 / G5 | 新空草稿预填本期；已有草稿保留标题/描述/附件/全部初始字段，显式应用本期才覆盖；明确不安排也不覆盖；未决创建先恢复原载荷；不同作用域不合并 | core 草稿 W2；views 完整既有表单 W3 | AC3 |
| V17 / G5 | 完整创建字段（含父任务/阶段/自定义属性/附件）与迭代版本变化；创建后按现有邀请、转交、补充信息、交付、验收流程完成 Web/真实 Electron 验收 | W4 产品 E2E，复用已有流程测试 | AC3、AC4、AC8 |

## Final readiness regression additions

| ID | 必需场景 | 规范验证层 / 工作包 | AC |
| --- | --- | --- | --- |
| V18 | advance 在认领后、上传后、映射前、回执提交后崩溃，后台仅恢复原批；旧租约 worker 晚到被隔离；暂时故障可重试，撤权停止读内容；无永久无人负责的 incomplete，无自动下一批/派发 | service 故障/并发 W1；core 查询绑定 W2 | AC5、AC6 |
| V19 | 同 actor 使用转换保留 draft 调用普通 upload/discard/create/bind/deliver/metadata/download/native capability 均不可旁路；专用预览逐次校验；取消/失权/删原任务/过期后不可读；消费后按协作权读取 | service/handler W1；Web/Electron 下载 W4 | AC5、AC6 |
| V20 | 账号 A→B→A、服务器 A→B→A、退出后回原身份：未知转换 key/kind/冻结载荷仍可恢复，B 看不到 A 内容或操作；旧响应不污染 B；存储失败禁止发送 | core StorageAdapter W2；真实切换 W4 | AC6、AC8 |
| V21 | options/materials/preparation 与四类回执使用共同 fixture；严格 code/kind/null/完成标识；BIGINT 超 JS 安全整数原样往返，前导零、负数、溢出拒绝；缺能力不开放入口 | handler W1；core schema W2 | AC6、AC8 |
| V22 | 旧协作回填包含禁用原作者；异常身份/中断迁移可诊断；授权/投影全切到 initiator；旧事件回执不变；关闭新入口后已转换任务继续可办理 | migration/service W1；兼容环境 W4 | AC4、AC8 |
| V23 | 双人竞争、双击、同键重放、提交回包丢失、outbox 投递重试：只一条任务/有效转换事件及按现有去重规则的一份接收人通知；self 分支不伪造他人通知；旧运行事件不启动执行 | service/outbox W1；真实通知及统计 W4 | AC1、AC2、AC6、AC7 |
| V24 | 固定旧客户端/服务器产物与独立库，分别实跑兼容方向；真实 Electron 打开原链接、刷新重开、受控文件下载/撤权；记录默认 gate 跳过项并在专用环境补跑 | W4 平台/发布验收 | AC8 |

### Planning-only evidence boundary

本轮允许验证四份规划文档、请求身份定义、追踪关系和隔离原型。真实事务/权限/文件字节完整性/通知去重/迭代计数/迁移/正式交付均未运行，不得将浏览器原型演示或本节计划表记为产品测试通过。修订完成仍保持 planning，必须等用户整体方案确认后才运行 `task.py start`。

## Rollback and integration risks

- 不混入当前工作树已有的大量其他修改；按本任务文件清单和对应工作区管理变更。
- `dependency-inventory.json` 是当前未提交依赖候选的指纹，不代表这些成果已通过验收或属于本任务；重新核对、按语义成组迁移并单独记录基线来源。本次不建工作树、不搬移代码。
- 首先冻结 W0；未完成共享资料与执行隔离时不允许通过“前端先加按钮”开放转换。
- 数据库/资料格式变化采用前向修复，已用转换记录不删除；关闭入口不抹掉已派发任务。
- 回归失败后修复对应工作包，不以已存在测试代码或测试收集成功代替运行通过。

## Final execution result — 2026-12-05

Approved W1–W4 behavior and affected component gates passed; see `research/completion-verification.md` and the three lane reports for exact normal/race/platform evidence and unrelated opt-in skips. Final9/9 native/Web and2/2 pinned compatibility cases passed with no source drift. All earlier planning-only claims remain dated historical scope, not current status. The check was decomposed into fresh per-package Go databases plus explicit password/native/compatibility environments; default legacy-auth `make check` was not falsely reported as executed.
