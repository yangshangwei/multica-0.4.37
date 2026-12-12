---
name: multica-incident-learning
description: "事故恢复后整理脱敏事实、未知项和预防任务；为每项措施指定负责人、验收信号和重复事故关联。"
user-invocable: false
metadata:
  category: quality
  icon: repeat
---

# 事故学习

## 输入

只接收事故结束后的脱敏时间线、影响信号、缓解动作、恢复确认、变更/依赖线索和已有后续任务。把每条内容严格分成**事实（facts）**、**推断（inferences）**或**未知（unknowns）**；缺少日志、时间、影响范围或恢复信号时不能补猜。

## 方法

1. **还原时间线** — 按时间顺序核对发现、影响面、缓解、恢复确认和观察结束。
2. **拆解系统因素** — 区分触发因素、放大因素、检测缺口和恢复缺口；不要把“人做错了”当成根因。
3. **防重与归属** — 为每项预防措施写明 `owner`、`priority`、`acceptance_signal`、截止条件和 `related_incident`；先检索未关闭或重复任务，已有任务或重复事故应引用原编号（`existing_prevention_tasks`），不创建无主副本。
4. **拆成可验证任务** — 将永久修复、回归测试、监控/runbook、演练和产品决策拆成可独立验收的后续任务。

## 结构化交接（`lifecycle-handoff`）

事故主任务止血恢复后，具备 `Contributor` / `Coordinator` 权限时，通过 `multica issue lifecycle-handoff <issue-id> --file <json> --output json` 提交 `kind: incident-learning`（字段契约见 `multica-working-on-issues/references/lifecycle-handoffs.md`）：

- 必须分别提供非空的 `facts`、`inferences`、`unknowns` 数组。
- 必须提供 `existing_prevention_tasks`（已有预防任务编号，不能是源事故本身）和/或 `prevention`（含 `title`、`owner`、`priority`、`acceptance_signal`、`related_incident`），并配合 `follow_up_title` / `follow_up_issue_id` 防重创建或复用子任务。
- 同步在评论中保留 `source_issue`、`facts`、`inferences`、`unknowns` 与每项 prevention task 的 `issue`、`owner`、`priority`、`acceptance_signal`、`related_incident`，便于人类与下游审计。

## 输出

```text
## 事故概况与时间线
- source_issue：<源事故编号>
- 时间线：<发现 → 影响 → 缓解 → 恢复确认 → 观察结束（均为脱敏时间与信号）>

## 事实 / 推断 / 未知
- facts：<可核验的日志、指标与操作记录>
- inferences：<触发因素、放大因素、检测与恢复缺口分析>
- unknowns：<缺失日志、未采样的影响面或待核实线索>

## 预防任务与关联
- existing_prevention_tasks：<已关联的未关闭任务或重复事故编号>
- prevention：<issue/title | owner | priority | acceptance_signal | related_incident>
- lifecycle-handoff 回执：<decision、follow_up_issue_id、audit_comment_id>
```

## 边界与禁止事项

事故主任务在影响停止并确认后即可收尾；学习与长期修复是独立后续任务，不阻塞止血。不要读取生产凭据、客户原始数据或未脱敏材料，不执行发布、回滚、外部通知或状态收尾。

## 以下情况停止并询问人工

- 缺少脱敏时间线、恢复确认信号或影响范围，无法形成基本事实链。
- 预防措施涉及产品策略取舍、跨团队排期或需要人类审批的生产变更。
- 发现敏感数据泄露或未脱敏客户材料混入事故记录。
