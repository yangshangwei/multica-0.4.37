# 分拣台快捷确认 — 开发任务与验证计划

日期：2026-12-06；状态：D1–D6 已完成；验证证据与限制见 [acceptance.md](./acceptance.md)。

需求：[prd.md](./prd.md)；技术方案：[design.md](./design.md)。以下任务是一条共享前端交付链，建议一个开发任务下按检查点完成，不为每个文件建立独立任务。

## 1. 实施前准备

- [x] 确认本次最新需求与技术方案，登记 Trellis 任务；按项目流程完成 planning → in_progress。
- [x] 将这三份规划文档转入正式任务目录，保留需求/验收 ID 和已选设计来源。
- [x] 记录当前工作树差异；规划时仓库存在大量其他变更，不能以 HEAD 版本覆盖当前文件。
- [x] 配置真实的 implement.jsonl/check.jsonl 引用，至少包含根 CLAUDE、分拣准入、项目小队、相关前端规范及本次设计文档。
- [x] 对受影响的现有测试先做基线检查，记录已有失败；不把已有失败伪装成本次通过或本次引入。

## 2. 任务拆分

| ID | 开发任务 | 主要产物/文件 | 依赖 | 验收覆盖 |
|---|---|---|---|---|
| D1 | 默认值与分配状态规则 | `core/triage/executor-selection.ts` 及纯规则测试；定义来源、原成员保留、显式清空、切项目行为。 | 规划确认 | AC02–AC06、AC08–AC09 |
| D2 | 只读候选与执行预检模型 | `core/triage/execution-context.ts`、出口；现有 views 预检迁移，保留私有环境 fallback 和单负责人启动语义。 | D1 接口固定 | AC04、AC10–AC13 |
| D3 | 执行专用选择器 | `views/triage/triage-executor-picker.tsx` 与组件测试；项目候选优先、搜索、禁用原因、焦点/重试。 | D1/D2 类型固定 | AC01、AC04、AC09、AC19 |
| D4 | 快捷确认表单与中英文文案 | `triage-execute-form.tsx`、`triage-fields.tsx` 最小开关、摘要与 locales；任务安排折叠和小型说明框。 | D3；可先按已固定接口搭布局 | AC01–AC02、AC14–AC15、AC19 |
| D5 | 双动作提交与结果恢复 | `triage-action-dialog.tsx`；必要的 page/history 衔接；显式 action、请求身份、共同锁、仅接受和结果核对。 | D2/D4 | AC07–AC09、AC13、AC16–AC18 |
| D6 | 集成回归、Web/Desktop 验收与规范补充 | core/views 回归、Web/Electron E2E、相关 spec 与用户指南更新。 | D1–D5 | AC01–AC19 |

### D1 完成条件

- [x] 用纯输入输出测试锁定优先级：用户操作 > 原候选 AI > 当前项目默认。
- [x] 原候选为成员与原候选为空分别覆盖；明确清空不能被视为“尚未初始化”。
- [x] 默认离线不选第二项；同项目默认排序刷新不换人。
- [x] A→B→A、切项目保留手动选择、旧请求晚到均有明确结果。
- [x] pair 更新/清空原子；原成员恢复不改变分拣责任人。

### D2 完成条件

- [x] 只使用现有查询，不新增 API、不触发资源准备/执行；未选中 AI 时也能预检唯一项目默认建议，不形成先选中才能加载的循环。
- [x] 必需 query 的 pending/paused/placeholder/error/access denied 状态不会被当 ready。
- [x] 保留可调用智能体的隐藏 runtime 在线 fallback。
- [x] 不把小队全部成员健康或 runtime 管理权限变为 triage 新门槛。
- [x] 原预检直接调用方迁移完成，不留重复实现或旧接口兼容转发。
- [x] 可接受和可立即提交的判断分开，合法离线/未绑定分配仍可仅接受。

### D3 完成条件

- [x] 真实 picker 可从下拉选择 agent/squad，不使用人工成员选项。
- [x] 项目组/工作区组去重、默认标识、搜索与分组重试可用。
- [x] 合法离线/未绑定项可选并显示仅可接受；无权/删除/归档项不能新选；当前失效项可明确清除，原有效成员可明确恢复。
- [x] keyboard/Escape/焦点恢复与 popup 门户符合现有组件。
- [x] 全局 AssigneePicker 不变更行为。

### D4 完成条件

- [x] 布局与用户确认的「快捷确认」一致，执行选择位于首屏。
- [x] 所有原字段继续受控并保存，默认状态取 settings。
- [x] 改派说明覆盖自动建议与手动选择；分拣说明仍为 audit reason。
- [x] 日期、迭代、标签折叠不丢值；错误展开并聚焦。
- [x] 提交时所有目标相关控件真正禁用；底部操作始终可达。
- [x] 英文/中文与长名称，不使用设计原型的虚构数据和 CSS。

### D5 完成条件

- [x] `submitDecision` 使用点击按钮对应的 action，并将 action 纳入意图签名。
- [x] 仅接受不走执行预检硬门槛，也不走执行接口；合法当前分配按规则保存。
- [x] 已知无效分配不自动清空；明确操作后再允许接受。
- [x] 两个按钮共用同步 inFlight 锁，字段在提交中不能被改写。
- [x] 传输失败保留同一请求；结果未明时不允许另一条动作抢跑。
- [x] pending/queued/failed 输出准确；上下文未变的启动恢复使用原 action ID，其他成员不获得未授权重试入口；上下文改变时引导正式任务重新确认执行。
- [x] 版本冲突保留本地草稿；局部会话 token 和 wsId/issueId 检查阻止旧回调关闭/导航/清理新弹窗，原 workspace 的正常缓存更新不受影响。

### D6 完成条件

- [x] core 规则矩阵只保留一份；views 测实际组件交互，不复制纯规则矩阵。
- [x] E2E 使用真实 API 和受控测试执行环境，记录接受状态与执行数量；不运行用户安装的真实 Agent CLI。
- [x] Web 常规/320px/中英文、Desktop 原生关键路径和 680px 窄窗通过。
- [x] 打开/搜索/换执行者零执行；仅接受零执行；成功入队恰好一条。失败且尚无 task 时原 action 恢复可创建第一条；已有 task 后任意重试不创建第二条。预检、授权或启动失败允许零条。
- [x] 普通接受、批量分拣、待分拣创建与项目默认配置回归通过。
- [x] 更新 `.trellis/spec/server/triage.md` 中前端入口相关约束，并在 views 侧增加快捷确认规范；若用户指南说明了本入口，同步中英文。
- [x] 做独立检查，保存验证记录；实现者不以自己的测试结果代替最终检查。

## 3. 并行与文件所有权

```mermaid
flowchart LR
  P[规划确认] --> D1[默认规则与测试]
  D1 --> D2[数据与预检]
  D1 --> D3[选择器]
  D3 --> D4[快捷表单与文案]
  D2 --> D5[提交与恢复集成]
  D4 --> D5
  D5 --> D6[端到端验收与规范]
```

- D1 先固定类型与行为样例；随后 D2 的 core lane 和 D3/D4 的 views lane 可并行。
- D2 独占 core 新模块及预检逻辑移出部分；D3/D4 独占新 picker/form、字段开关、文案。
- D5 为单一集成人负责，独占 `triage-action-dialog.tsx` 及必要 page/history 改动，避免多人同时改提交逻辑。
- D6 由独立检查者执行；发现问题按文件责任返修。测试与实现使用原生子代理，不建立不必要的常驻协作进程。

## 4. 测试归属与现有基础

| 层级 | 新增/扩展内容 | 复用基础 |
|---|---|---|
| core 纯规则 | precedence、来源、pair、A→B→A、清空、合法分配 payload | `projects/execution-squad.test.ts` 的配置顺序约定 |
| core hook/API | 查询身份、暂停/错误、私有 runtime、提交动作/意图 | `triage/mutations.test.tsx`、`api/triage-client.test.ts` |
| views 真实组件 | 可点击选择、改派说明、任务安排、仅接受、可恢复失效候选、按钮锁 | `triage-action-dialog.test.tsx`、`triage-execution-preview.test.tsx` |
| views 结果恢复 | accepted+failed/pending/queued、原授权者与原动作重试 | `triage-execution-status.test.tsx` |
| backend 既有契约 | 接受不执行、字段/权限回滚、执行幂等、响应丢失后恢复 | `server/internal/handler/triage_test.go`、`triage_boundary_test.go` |
| Web E2E | 用户截图同类路径、项目默认、直接换人、仅接受与恰好一次派发 | `e2e/triage.spec.ts`、`triage-branches.spec.ts`、`triage-layout.spec.ts` |
| Desktop E2E | 原生弹窗、菜单焦点、两种提交、窄窗 | `e2e/triage-desktop.spec.ts` |

现有执行预览测试把 `TriageFieldsEditor` mock 为 null，无法证明选择入口真实可用。必须增加至少一条挂载真实执行选择器、完成真实选项选择并断言 payload 的回归。

现有 `triage_test.go:955` 验证普通接受不会执行或继承项目默认。这条仍应通过：新默认只由执行弹窗明确写入 fields，不修改服务器普通接受语义。

## 5. 验证命令与运行条件

以下为原始验证计划；实际执行范围、结果与限制以 acceptance.md 为准。仓库根目录：`/Volumes/artisan/code/2026/multica-0.4.37`。

### 定向检查

```bash
pnpm --filter @multica/core test triage api/triage-client.test.ts projects/execution-squad.test.ts
pnpm --filter @multica/views test triage
pnpm --filter @multica/core typecheck
pnpm --filter @multica/views typecheck
pnpm --filter @multica/core lint
pnpm --filter @multica/views lint
```

新增文件命名确定后补入最小迭代命令；先看有意义的失败，再实现对应行为。不要把无关测试重跑多次当作增加证据。

### 集成检查

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm knip
pnpm exec playwright test e2e/triage.spec.ts e2e/triage-branches.spec.ts e2e/triage-layout.spec.ts
pnpm exec playwright test e2e/triage-desktop.spec.ts
```

- Web E2E 必须使用该工作区的生产构建，按 `.trellis/spec/web/frontend/e2e-run-environment.md` 启动；不拿 Next dev 首次编译超时当产品失败。
- Desktop 用当前构建的 renderer 和专用临时 profile；测试后清理自己创建的资源。
- 使用 `TestApiClient` 和测试创建的 fake runtime/fake executable，不启动真实智能体或使用真实模型额度。
- `pnpm knip` 等全库检查如已有基线问题，必须给出新旧差异与具体证据，不能笼统宣称通过。
- 若仅前端修改，后端沿用已确认契约；至少用真实 API E2E 验证零执行与幂等。若新增/改动 Go 回归或实现，使用隔离测试库并运行带 Agent CLI guard 的定向 Go 测试及 `make test`。确认 `DATABASE_URL` 指向隔离库后才能跑 DB 测试。
- 若最终需要全流水线，使用 `make check`；不要在已经完成同一验证后无条件重复整套流水线。

## 6. 交付与回滚检查点

1. D1 完成：规则与契约测试可单独评审。
2. D2–D4 完成：可交互界面评审，检查与「快捷确认」视觉方向一致。
3. D5 完成：真实接受/执行回执和幂等恢复评审。
4. D6 完成：附测试输出、Web/Desktop 截图、剩余限制，才可声明完成。

提交按规则模块、界面、集成/验证形成可审阅变更；提交信息遵循仓库 Lore 协议。回滚以撤回本功能前端提交为边界，不回写已接受任务的真实负责人和历史。

## 7. 本轮交付状态

- D1–D6 已完成：选择规则、只读预检、执行者选择器、快捷表单、提交恢复和 Web/Desktop 验收。
- 需求与验收编号保留；19 条标准的证据详见 [acceptance.md](./acceptance.md)。
- 全量 Go 留有一个未修改的 Agent 计数测试间歇失败（定向连续 3 次复跑通过），knip 留有既有报告；不得宣称全库检查全部通过。
- 未部署、发布或推送。本功能已验证差异独立提交，主工作区其他任务修改保持不变。
