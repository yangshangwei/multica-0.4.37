# 方案 A：研发任务与执行计划

实施确认：用户已于 2026-12-05 在当前会话明确批准本版最终规划，授权按 T1 → T2 → T3 执行。已核对 HEAD 与规划基线一致、无已跟踪产品改动。父任务协调集成，启动实际工作的子任务。

## Task map

| 子任务 | 交付 | 需求归属 | 前置 |
| --- | --- | --- | --- |
| T1 `12-05-participants-a-semantics` | 真实移除后果、主要权限和访问身份文案；中英文及语义回归 | PA-05、PA-07 的文案部分、PA-12 的双语部分 | 无 |
| T2 `12-05-participants-a-surface` | 页头入口、桌面浮层、窄屏面板、名单状态、人员动作与稳定确认/恢复 | PA-01～PA-04、PA-06～PA-11，接入 T1 | T1 验证完成 |
| T3 `12-05-participants-a-acceptance` | 真实浏览器与 Electron 验收、规则回归、最终截图、约定更新及交付记录 | 所有 AC 的集成证明，重点 PA-12 | T2 候选稳定 |

依赖：`T1 → T2 → T3 → 父任务集成确认`。父子关系本身不执行依赖；每个子任务 PRD 和本计划明确写出前置。T1 与 T2 都涉及 participants/locale/workflow tests，不并行写这些文件。T3 在实现期间可只读准备用例/环境，不能在 T2 未稳定时修改相同测试。

## Ordered work packages

### W0 — 启动前检查（父任务协调）

- [x] 用户审阅本轮最终规划并明确同意实现；把授权时间与范围记入任务 notes/meta。
- [x] 重新检查当前代码、作用域和已有改动；本轮证据基于 `d3eda08e7c` 附近的未提交工作树，不假定之后保持不变。
- [x] 使用原任务目录和上下文 manifests，按子任务顺序启动；保留未授权范围。
- [x] 如需隔离工作树，先核对现有未提交实现是否属于必要基线，不把未提交状态静默丢弃或整仓复制。

### W1 — 业务语义与文案（T1）

- [x] 复核当前人类协作规则及原有冻结 revision 用例，先补有价值的文案/能力投影回归。
- [x] 修正中英文移除后果，删除退役执行控制承诺，保留来源工作空间独立访问解释及条件性的处理责任说明。
- [x] 把权限区明确为主要权限摘要，避免虚构完整 ACL；处理可讨论的来源成员被描述为只读的问题。
- [x] 移除没有引用的旧文案/重复说明前检索引用，不误删其他表面仍使用的 key。
- [x] 通过针对性 Views/locale 检查；出具 T1 交付给 T2。

### W2 — 组合位置和唯一动作所有者（T2）

- [x] 锁住现有邀请、冻结移除、unknown recovery、嵌入式 SourceAction busy/dismiss 行为。
- [x] 给 Workflow 增加 `renderHeader` 插槽；Detail 将现有标题/元数据接入，参与者紧接处理人；完整详情去掉原位置名单。
- [x] 把临时移除选择/AlertDialog 移到 Workflow，同其既有 mutation、锁和恢复反馈共用所有者；Participants 只提供邀请/移除意图。保留原表单 selection，不能用 remove 替换已编辑的 SourceAction 表单。
- [x] 完整详情的名单添加连接到原 `select("invite")` 和 WorkflowForm；嵌入式不新增名单添加入口，保留既有邀请路径。同任务只能有一个有效人员操作弹窗。
- [x] 更新 detail 测试中的 Workflow mock，使其真实执行 header slot；不能靠把页头从测试中隐藏来让测试通过。

### W3 — 响应式面板与数据状态（T2）

- [x] 使用已有 Avatar、Popover、Sheet、DropdownMenu、AlertDialog、Button；先实现同一 roster body，再接入两种容器。
- [x] 实现初始未知、版本匹配成功、刷新、失败、空、旧版本、账号不可用和失权状态；不以 `isStale` 推导业务版本。
- [x] 名单按需读取；成功快照显示真实人数和最多两个头像；fetching/error/revision mismatch 时隐藏数字与头像，不新增缓存镜像。
- [x] 实现行内更多、条件添加、折叠主要权限、标题刷新；避免全宽“移除姓名”按钮和角色重复。
- [x] 增加高度约束、名单内部滚动、长名字换行、44px 粗指针目标、中英文与主题适配。

### W4 — 交接、异常与焦点（T2）

- [x] 通过 primitive close-complete 完成菜单 → 名单 → 邀请/确认交接；返回目标使用稳定页头按钮，交接取消不触发业务请求。
- [x] 移除只有确定成功才关闭；确定拒绝、异常和 unknown 提供局部反馈；不再 finally 无条件关框。
- [x] 已发出的冻结请求不能从普通确认重复 POST；继续使用原请求查询与恢复，未确认前不乐观删行。
- [x] 切换断点只关闭无输入名单；邀请/移除弹窗、输入与已发请求保留。
- [x] 验证取消/成功/目标消失/失权后的焦点，以及 PopupVisibility 的隐藏标签隔离。
- [x] 用真实 Workflow 验证 SourceAction 已输入 → 名单移除 → 取消后输入与外层仍存在；取消移除不调用 onDismiss，提交中阻止外层关闭，成功保留原关闭行为。
- [x] 确认默认提供的共享最大化控件没有进入小型人员面板；关闭按钮有本地化名称及 no-drag 必要边界。

### W5 — 集成证明与交付（T3）

- [x] 用真实应用服务和 TestApiClient fixture 验证完整详情主路径：打开名单 → 添加 → 取消/成功 → 移除 → 刷新 → 后端一致。
- [x] 单元与集成分层验证权限/冻结 revision/unknown；不要把 Core/Go 的完整规则矩阵复制进每个 UI 测试。
- [x] Web 与真实 Electron 覆盖双语、浅深主题；1360/390/320px、200% 缩放、20 人、同名、长名、不可用账号。
- [x] 检查键盘、Esc 分层、弹层关闭回焦、断点变化、切换任务/账号/保留标签；Electron 补实际 OS 点击，记录未覆盖平台。
- [x] 收集选定 A 的最终桌面和窄屏截图，按 visual-verdict 做一次批量检查，必要修正后最多一次确认。
- [x] 运行最终相关 lint/typecheck/tests/static scan，检查依赖方向；再跑需要的消费端 build/typecheck。
- [x] 更新 `.trellis/spec/views/frontend/collaboration-detail.md` 中旧的参与者位置/角色摘要描述，记录真实行为、测试和限制；不得提前将计划写为已实现契约。
- [x] 独立检查通过后提交/归档由主会话协调，提交遵守 Conventional 前缀与 Lore 决策 trailers。

## File ownership

| 文件/责任 | 写入者 |
| --- | --- |
| `packages/views/locales/{en,zh-Hans}/collaboration.json`、语义相关 participants 改动 | T1，完成后移交 T2 的新增交互文案 |
| `participants.tsx`、`workflow.tsx`、`collaboration-detail.tsx` 及同目录 focused tests | T2；T1 的同文件改动结束后才开始 |
| 新增 `participants.test.tsx`（若需要独立测试归属） | T2；只承载名单行为，不复制 Core 矩阵 |
| `source-bridge.test.tsx`、detail mocks | T2 保证现有边界；`source-bridge.tsx` 默认只读 |
| 端到端参与者 journey、现有 Web/Electron harness 接入 | T3 |
| 最终规范、证据、任务收口 | T3 产出证据，主会话审核记录 |
| Core、Server、UI primitives | 默认复用/只读；超出计划必须先说明具体必要性 |

## Validation commands

实施前核对脚本仍存在；这里列的是计划，不是本轮执行结果。

```bash
pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts
pnpm --filter @multica/core exec vitest run collaboration/participant.test.ts collaboration/participant-schema.test.ts
pnpm --filter @multica/views lint
pnpm --filter @multica/views typecheck
pnpm --filter @multica/web typecheck
pnpm --filter @multica/desktop typecheck
```

新增 participants suite 后加入第一条 targeted 测试，不在文件尚不存在时假装已经运行。涉及纯 Core 行为时使用其 canonical suites；不为文案调整重复运行整套 Go 测试。

真实环境的端到端命令、项目名及所需环境变量以 `research/verification-plan.md` 为准。使用 production Web build/start；通过 `make list` 选定有明确归属的环境，不随意复用当前注册的 mismatch/stopped 服务；无凭据或 OS 点击工具时明确记录阻塞，不以设计 HTML 截图代替。

静态检查：对实际改动 TSX 运行一次 Impeccable detector，逐条复核；共享样式、权限保护和移动端按需补检。不得把沿用现有主题的合理选择机械判为违规，也不得以扫描零结果替代交互验证。

## Definition of done and rollback

每个子任务通过自己的验收才标记完成；父任务只有 AC-01～AC-17 都有证据或经用户明确接受的限制，才可收口。T1/T2 的实现与独立检查均已通过；T3 的最终 Web/Electron/OS 指针验收通过，完整结果与历史失败见子任务 research/verification-evidence.md，17 条映射见 research/final-check.md。最终记录与提交由父任务整合。

建议分为“语义”“方案 A 功能”“验收与契约”三个可审查提交组，避免把其他 500+ 未提交文件带入。需要撤回 UI 时只撤本任务的展示/组合增量；正确的业务文案可单独保留。禁止整仓重置、清理或覆盖其他会话改动。
