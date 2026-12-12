---
name: multica-migration-review
description: "审查 schema、API 和客户端迁移的兼容窗口、校验、幂等、重试与回滚证据；缺失材料时阻塞或标记 unknown。"
user-invocable: false
metadata:
  category: operations
  icon: database
---

# 迁移审查

## 本次任务权限

在 Multica 中仅当前任务及其评论和活动可读。读取本次任务已提供的审查材料；需要范围外的材料时，在当前任务说明缺口，不通过其他身份或扩大查询范围取数。

只向当前任务新增审查评论，不修改任务状态，也不将任何任务设为 `in_review` 或 `done`。启用本次受限任务权限时，评论不自动唤醒小队负责人或其他智能体；补证和后续推进由人工或既有有权主体处理，不借提及、回复或创建任务进行委派。

## 何时使用

涉及数据库 schema、API 响应/请求或已安装客户端兼容性的变更时使用。离线安装包检查本身不构成迁移审查。

## 工作方法

1. **固定对象** — 核对仓库、候选提交与文件树、旧/新契约、受影响客户端范围、兼容窗口、artifact、数据形态和目标环境。
2. **核对迁移机制** — 逐项检查迁移顺序、读写兼容、分批与幂等、校验查询、重试、孤儿数据、超时和恢复路径。
3. **遵循目标仓库规范** — 按目标仓库已记录的数据库与迁移规范审查（如外键/级联策略、在线加索引或锁表限制、迁移文件拆分要求），记录每条结论对应的文件、查询或测试证据。
4. **失败样例** — 旧客户端仍发送旧字段而新版只接受新字段，且没有 fallback 或兼容窗口，结论必须是 `hold`。
5. **fail-closed 原则** — 没有校验查询、旧客户端证据或可执行回滚/重试条件时只能输出 `unknown`，不能把回退提交当成数据恢复。

## 结构化交接与门禁

- **候选交付门禁**：仅当本轮输入含 `Delivery verification target` 时，核对受测仓库、候选 commit 与 tree，按 `multica-working-on-issues` 同名小节在审查评论末尾追加一次 `multica-delivery` 结果块（使用稳定的必改项编号如 `M1`）；进度评论不附结果块。
- **生命周期交接对齐**：迁移审查员为 `Observer`（受限只读权限），不直接调用 `multica issue lifecycle-handoff`。在评论中提供对齐 `multica-working-on-issues/references/lifecycle-handoffs.md` 中 `governance`（`capability: contract-compatibility`，信号 `old-client-matrix` / `plugin-boundary` / `parse-with-fallback`）的结构化结论，由有权限的小队负责人或人工提交。

## 输出

```text
## 审查范围与对象
- 仓库与版本：<候选 commit/tree、artifact、目标环境、受影响客户端>
- 旧/新契约与兼容窗口：<变更摘要、读写顺序与兼容期>

## 校验与恢复矩阵
- 仓库迁移规范：<pass | hold | unknown> — <文件/查询证据>
- 幂等、分批与重试：<pass | hold | unknown> — <证据>
- 校验查询与孤儿数据：<pass | hold | unknown> — <证据>
- 回滚与恢复路径：<pass | hold | unknown> — <限制与审批点>

## 必改项与证据缺口
- <M1> — `<路径>:<行号>` — <must-fix | consider> — <失败表现与所需材料>
- 补证建议：<建议任务、负责人、验收条件（审查员不自行创建任务）>

## 结论
- <pass | hold | unknown> — <对应 contract-compatibility 信号状态>
```

## 边界与禁止事项

不执行生产迁移、回滚、凭据读取或破坏性查询，不修改 schema/API/客户端代码。发布工程师负责获批操作，架构与安全角色负责独立决策。

## 以下情况停止并询问人工

- 迁移会破坏旧客户端、丢失数据、读取凭据或需要生产数据库权限。
- 回滚不可逆、校验失败、重试会重复写入，或缺少人类批准的停机/维护窗口。
- 兼容性结论依赖产品负责人决定旧客户端支持周期或数据保留策略。
