# 分拣台快捷确认 — 技术方案

日期：2026-12-06；状态：待评审的设计草案。需求与验收以 [prd.md](./prd.md) 为准；开发顺序见 [implement.md](./implement.md)。

## 1. 方案结论

采用共享前端改动，复用现有查询、接受动作和重试接口。核心路径不新增数据库字段、迁移、依赖或 API，不改变后端分拣准入与小队负责人执行语义。

把「执行者建议与选择」「本次执行预检」「接受动作提交」分开处理。项目默认只是当前表单的建议；只有用户明确点击接受类按钮后才保存分配。

## 2. 架构与文件责任

```mermaid
flowchart TD
  A[工作区、任务、项目查询] --> B[执行者候选与默认规则]
  B --> C[快捷确认表单]
  C --> D[只读执行预检]
  D --> C
  C -->|仅接受| E[现有 triage action: accept]
  C -->|接受并执行| F[现有 triage action: accept_and_execute]
  E --> G[接受结果]
  F --> H[接受事务提交]
  H --> I[准备资源并尝试排队]
  I --> J[pending / queued / failed]
  J --> K[现有执行状态与原 action 重试]
```

| 文件/模块 | 计划责任 |
|---|---|
| `packages/core/triage/executor-selection.ts`（新增） | 无 UI 的默认选择/身份来源/切项目规则；原负责人 type/id 成对维护。 |
| `packages/core/triage/execution-context.ts`（新增） | 把当前 views 内只读预检与该功能新增的候选查询组合收敛为 headless hook；显式接收 wsId，不接入全局工作区。 |
| `packages/core/triage/index.ts` | 只导出该功能实际需要的类型、规则和 hook。 |
| `packages/views/triage/triage-executor-picker.tsx`（新增） | 执行专用选择器；复用 PropertyPicker/PickerItem/PickerSection、ActorAvatar、搜索模式，不改全局 AssigneePicker。 |
| `packages/views/triage/triage-execute-form.tsx`（新增） | 快捷确认布局、项目入口、安排折叠、改派与检查状态；受控字段，提交仍归 action dialog。 |
| `packages/views/triage/triage-fields.tsx` | 最小增加 `showProject`/`showAssignee` 可选开关（默认 true）与必要的禁用透传，复用既有字段组件。 |
| `packages/views/triage/triage-execution-preview.tsx` | 保留摘要展示；只读数据组合移至 core，更新直接调用方，不留内部兼容转发层。 |
| `packages/views/triage/triage-action-dialog.tsx` | 分支渲染快捷表单，统一接受提交函数、并发保护、草稿与冲突恢复。 |
| `packages/views/triage/triage-page.tsx`、`triage-history.tsx` | 优先复用现有结果定位/状态；仅补足 compact 路径遗漏，不重建执行状态系统。 |
| `packages/views/locales/{en,zh-Hans}/triage.json` | 文案与错误恢复动作。 |

提取只限本功能的数据组合，不顺便重构项目小队管理、全局负责人选择器或其他页面。React Query 持有服务端数据；弹窗字段/来源为局部 state，不新增 Zustand store。

## 3. 数据读取与兼容

复用：`memberListOptions(wsId)`、`agentListOptions(wsId)`、`squadListOptions(wsId)`、`runtimeListOptions(wsId)`、`projectDetailOptions(wsId, projectId)`、`projectResourcesOptions(wsId, projectId)`。

- 项目默认通过 `getProjectExecutionSquads(project)[0]` 读取，兼容旧 singleton 与新数组；不直接只读旧字段。
- 列表必须按 workspace 校验。项目详情还必须满足返回 ID 与当前 projectId 相同。
- 完整成员/资源数据继续留在 Query。hook 只返回派生候选、已选身份、检查结果和只读重试回调。
- 项目详情使用既有 `protectProjectRequest` 和 signal，避免自行创建忽略撤销/删除保护的读取路径。
- 查询加载、失败、暂停、占位数据与成功空列表分开；错误或访问拒绝的缓存不能作为当前授权依据。
- 目标检查集合为“当前选择 + 尚可应用的项目默认建议”，后者最多一个。原负责人为空/成员时也要读取默认小队及其负责人所需信息，不能等选中 squad 才加载。
- 默认建议使用独立的 prospective target readiness；不依赖要求“已选中目标”的 canExecute，也不被尚未填写的优先级等普通字段阻止。候选列表共享既有列表查询，避免逐项创建完整预检请求。
- 另一组候选加载失败不能无理由阻断已经可检查的目标。
- 不增加全小队逐个 roster 预取，避免把列表展示变成 N+1 请求；项目小队健康不是此次启动门槛。
- 现有 API 的宽松解析若把异常响应归为空，不能在 UI 中凭空推断“后端数据正常”。本次新增派生逻辑需保守处理，整体解析层改造不混入本任务。

## 4. 默认选择与草稿模型

### 4.1 状态

保留现有 `fields: TriageFields`、`reason`、`revision`、请求意图与提交锁。新增必要的身份来源元数据：

```ts
type SelectionSource =
  | { kind: "initial" }
  | { kind: "project-default"; projectId: string }
  | { kind: "user" }; // 包括用户明确清空
```

原候选身份保留在初始 item 快照中，用于可见的改派说明与显式恢复。执行候选仅支持 agent/squad，但 `fields.assignee_*` 仍能保留原 member，从而让仅接受遵守原契约。

type/id 不允许独立写入。清空、恢复、选择与默认带入均通过同一 pair patch 操作。

### 4.2 事件与转换

| 事件 | 转换 |
|---|---|
| OPEN | 按原 item/settings 初始化，source=initial；原候选 AI 即使离线也保留。 |
| DEFAULT_READY | 仅当前项目、当前会话、无原 AI 且未被用户操作覆盖时，带入唯一默认并记录 projectId。 |
| USER_SELECT / USER_CLEAR / RESTORE_MEMBER | 更新 pair，source=user；异步默认以后不再覆盖。 |
| PROJECT_CHANGE | 若 source=project-default，先恢复原始基线再为新项目求值；source=user 则保留；预检按新项目重算。 |
| QUERY_REFRESH | 只更新可用性；同一项目内不把已选默认切换到新的排序第一项。 |
| REVISION_REFRESH | 更新 revision 并废弃旧请求意图，保留用户草稿；若资源已不可分拣，转到现有结果恢复流程。 |
| WORKSPACE/ISSUE_CHANGE | 关闭或以新 key 重挂载，并使旧会话 token 失效；旧请求完成不能关闭/覆盖新任务的弹窗。 |

尽可能以纯转换函数测试规则。若通过 effect 应用默认，应使用函数式更新，并在更新时核对会话 token、wsId、issueId、projectId、source 与当前 candidate，不能依赖发请求时捕获的旧 fields。

每次打开弹窗生成局部会话 token；切任务、切工作区、关闭/卸载令旧 token 失效。请求捕获 token 与 wsId/issueId，await 后只有仍属当前会话才能调用 UI 的 onSuccess/onClose、导航或清理草稿。旧请求仍由 core mutation 按原 workspace 正常更新缓存；忽略的是陈旧 UI 副作用。单靠 React key 重挂载无法阻止旧异步函数调用父级回调。

## 5. 可分派与可执行分开

### 5.1 接受资格

`canAccept` 只表达普通接受的字段/关联规则与本轮提交状态：优先级、日期、项目和负责人引用合法、没有已知访问丢失、没有进行中的或结果未明的提交。

执行环境离线、未绑定或执行资源预检失败不自动禁止仅接受。若负责人被明确证实已删除、归档或无分派权限，必须先让用户更换/清除/恢复。只读检查未知不等价于分派已获授权，服务器仍负责接受校验；不能在 UI 静默改目标来“保证成功”。

### 5.2 立即提交执行资格

沿用现有 triage 前端门槛：

1. 选择为 agent/squad。
2. 实际必需查询成功且身份匹配；pending、placeholder、paused、error 都不算可执行。正常后台刷新无需清空已选身份。
3. 当前用户、agent 或 squad/leader 有效且有调用权限。
4. leader/agent 已绑定执行环境；可见 runtime 必须为当前工作区、有效且 online。
5. runtime 详情不可见时，保留 `agent.runtime_availability === "online"` 的既有允许分支。
6. 所选项目及资源通过当前已有的基础校验。

`canExecute = canAccept && executionReadiness === "ready"`，不复用 `canAccept` 代替预检。

服务端 `AgentReadiness` 允许普通 offline 为 waitable。本期 UI 沿用在线确认策略，但不得为配合 UI 修改后端，让其他入口失去合法的离线排队能力。

### 5.3 不把小队配置健康当执行权限

`getProjectSquadReadiness` 要求完整 roster、可见实际 runtime 与全体机器覆盖；这是项目配置健康规则。triage 服务端给小队负责人排队，不保证所有成员同时运行。

因此不直接用该 helper 的 `ready/available` 作为按钮开关，不因非负责人成员离线增加新的硬门槛，也不增加“整个小队全部可用”的展示承诺。

资源摘要中的“所在机器”与“独立工作树”只能来自真实资源数据；它不是资源准备成功的承诺。更强的完整资源/成员预检作为独立后续课题。

## 6. 界面与交互实现

- `action === "accept_and_execute"` 才使用新表单，其余 action 保留既有结构。
- 项目选择置于顶部；执行者仅出现一个入口。安排折叠复用 `TriageFieldsEditor(showProject=false, showAssignee=false)`，迭代控件保留原 capability 判断。
- 选择器复用 Base UI/PropertyPicker 的门户与焦点行为，不在滚动容器内自行绝对定位菜单。
- 项目候选优先、去重、默认标识、分派资格与立即执行资格由派生模型分别提供；显示层负责分组、搜索和选择。合法离线/未绑定行可选但标记仅可接受；已确认不可分派的行不能新选。
- 已失效当前目标允许显示中性“原执行者已不可用”及恢复操作，不展示已被撤权的详情缓存。
- 主按钮和仅接受按钮显示各自的校验原因。失效引用必须提供“移除失效分配”等显式动作。
- 排列使用已有语义 token、角色字号、Dialog 与 Button；不复制原型 CSS，也不新增视觉组件库。
- 将巨大 reason textarea 改为两行分拣说明，保留最大字符数；该值仍映射现有 `reason`。
- 折叠区域出错时先展开，再将焦点移到真实输入/触发按钮。
- 提交时禁用所有目标和字段修改，保留可读摘要；不得只用 pointer-events 模拟禁用。

## 7. 提交、幂等与结果

把现有 `submit()` 改为显式接受目标动作的提交入口：

```ts
submitDecision("accept" | "accept_and_execute")
```

这只是本地函数设计，网络结构仍为现有 `TriageActionInput`。`action` 来自用户点击的按钮，不能继续无条件取弹窗入口 action。

流程：

1. 先检查全局 in-flight/结果核对状态，再按目标 action 运行所需校验。
2. 生成包含 action、fields、revision、reason 等的完整 payload signature。
3. 相同意图复用 request_id；明确改变动作/字段/revision 后生成新 ID。
4. 同步设置 inFlight，再调用现有 `useTriageAction(wsId)`；两个按钮共享锁。
5. 网络结果不明时保留已提交 payload 和 ID；提供核对/原请求重试，不允许同时把它改成另一个接受动作。
6. 收到结果后按 admission + execution_status 呈现，不依靠 HTTP 200 宣称已运行。

| 回执 | 界面处理 |
|---|---|
| accept + not_requested | 正常接受完成，任务进入正式列表，不创建执行。 |
| accept_and_execute + pending | 任务已接受、执行提交仍待恢复；沿用现有结果定位。 |
| queued + task_id | 显示已排队，允许进入正式任务；不伪装为 running。 |
| accepted + failed，执行上下文未改变 | 显示已接受但启动失败；调用原 action 的 retry 接口。尚无 task 时可创建第一条；已有 task 时必须返回原 task。 |
| 原 action 重试报告执行上下文改变 | 保留已接受事实，引导到正式任务重新明确执行；不重复接受、不自动把旧授权换成新执行目标。 |
| 提交前校验/403/409 | 保留草稿，恢复访问或刷新版本；不能执行另一条隐式接受。 |
| 未知状态/异常回执 | 使用既有 schema/default 分支与结果核对，不能默认显示成功。 |

现有 `TriageExecutionStatus` 已提供原授权者重试与其他成员只读状态。本期优先补齐从新弹窗到该状态的衔接，以及上下文变化时到正式任务的明确出口，不复制第二套失败重试逻辑。

## 8. API、兼容与回滚

- 现有 action endpoint 支持当前所有字段；不新增 `executor_id` 或人工 owner 字段。
- 原普通接受的服务端行为仍不继承项目默认、不触发执行。默认选择只在新弹窗表单中计算，最终以明确 fields 提交。
- 旧前端可继续连接同一服务端；旧 singleton 项目执行配置继续读取。
- 不增加全局 feature flag；该改动为现有单一入口内的局部行为。
- 回滚只需撤回本功能前端与相关文案，不涉及数据迁移或项目配置恢复；已经接受的任务保持其真实分配及执行历史。

## 9. 检查策略与主要风险

纯规则矩阵放 core；界面只测试实际选择、按钮动作、错误恢复、焦点和具名回归。不能继续把 `TriageFieldsEditor` 全部 mock 掉后声称验证了“用户可以选择执行者”。

| 风险 | 控制方法 |
|---|---|
| 异步默认覆盖用户选择 | 来源元数据、身份核对、慢响应/A→B→A 测试。 |
| 两个接受按钮复用错 action/request_id | 目标动作显式参数、payload signature 包含 action、交叉点击测试。 |
| 无效 AI 导致仅接受仍无出口 | 分派与执行资格分离、显式清除/恢复及真实接受回归。 |
| 把私有 runtime 不可见当无权调用 | 保留已有 hidden-runtime 用例，不使用 runtime 管理权限替代调用权限。 |
| 过强小队预检阻断合法执行 | 不套用完整小队配置 helper，验证非负责人离线不新增门槛。 |
| 先接受后启动失败被当成全失败 | 回执三状态、原 action 重试、执行数量断言。 |
| 与其他工作区改动冲突 | 实施前检查当前 diff，只触及本功能文件；不使用清理/reset 覆盖他人变更。 |

技术证据：`triage_actions.go:212,294,318,375,549,558,618,629,702`；`agent_ready.go:105,129`；`triage-execution-preview.tsx:151`；`triage-execution-preview.test.tsx:236`；`triage_test.go:955`。位置以规划时工作树为准。
