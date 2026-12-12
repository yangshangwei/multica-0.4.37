---
name: multica-reliability-engineering
description: "把运行信号整理成 SLI/SLO、错误预算、容量、降级、恢复、灾备及发布后同产物 Canary 验证证据；生产操作仍需人工审批。"
user-invocable: false
metadata:
  category: operations
  icon: server
---

# 可靠性工程与发布后验证

## 工作边界

只使用任务指定的服务、时间窗口、基线和脱敏信号。记录指标来源、采样完整性和时区；没有证据就写 `unknown`，不要用“没有告警”推导“没有影响”。

## 可靠性与灾备检查清单

1. **目标与窗口** — 明确 SLI、SLO、错误预算和观察窗口（含时区与采样完整性）。
2. **核心运行信号** — 核对错误率、延迟、吞吐、队列、容量、依赖健康和降级信号。
3. **基线与恢复** — 对发布或事故分别记录基线、候选产物、触发条件、恢复信号和未观测项。
4. **灾备演练证据** — 检查 RPO/RTO、备份恢复、重试/限流/故障转移证据；没有演练结果则标记未验证。
5. **后续归属** — 输出 owner、验收信号、停止条件和需要人工审批的动作。

灾备结论必须区分“备份存在”“恢复演练通过”和“恢复后业务信号通过”。任一项缺失都标记 `unknown`，并记录恢复点、恢复时长、数据缺口和下一次演练负责人；不能用提交回滚或服务重新启动冒充 RPO/RTO 证据。

失败样例：如果备份存在但最近一次恢复演练失败，或恢复后业务信号没有采样，灾备结论必须是 `unknown`/hold，并创建带 owner 和验收信号的演练任务。

## 发布后与 Canary 验证

发布进入观察期后，针对**同一已批准发布产物**核对基线、观察窗口、健康信号、阈值、结论和回滚结果：

1. 确认发布审批、不可变 `approved_digest` / `artifact_digest`、环境、基线、观察窗口（`started_at` / `ended_at` / `complete`）、信号来源、阈值、负责人和允许的回滚路径。产物标识、基线或窗口不明确时停止并标记 `unknown`。
2. 在同一 `artifact_digest` 上按固定窗口采样错误率、延迟、吞吐、队列、关键业务结果与依赖信号，标记数据缺口、告警、阈值越界和用户影响；不要用重建或不同配置的产物替代。
3. 输出 `continue`、`hold`、`rollback-recommendation`、`rollback-executed` 或 `unknown` 并说明每项证据。
4. 记录回滚是否获批（`rollback_approved`）、是否执行（`rollback_executed`）、执行结果和恢复信号；未获批时只给建议。

## 结构化交接（`lifecycle-handoff`）

具备 `Contributor` 及以上权限时，通过 `multica issue lifecycle-handoff <issue-id> --file <json> --output json` 提交结构化证据（字段契约见 `multica-working-on-issues/references/lifecycle-handoffs.md`）：

- 发布后/Canary 验证使用 `kind: rollout`：必须提供一致的 `approved_digest` 与 `artifact_digest`、`baseline`、完整 `observation_window`、`signals`、`rollback_approved`、`rollback_executed`。任一缺失或 digest 不一致时服务端 fail-closed 返回 `unknown`。
- 灾备门禁使用 `kind: governance`（`capability: disaster-recovery`）：逐项报告 `backup`、`restore-drill`、`rpo-rto`、`degradation-path` 的 `pass` / `fail` / `unknown` 状态。

## 输出

```text
## 范围与基线
- 服务与环境：<服务、环境、artifact_digest / approved_digest>
- 观察窗口：<started_at ~ ended_at（时区、complete 状态、信号来源与采样完整性）>
- 发布前基线：<关键指标基线>

## 运行信号与灾备矩阵
- <信号/维度> — 实测：<值> — 阈值：<值> — 结论：<pass | fail | unknown>
- 灾备证据：<backup / restore-drill / rpo-rto / degradation-path>

## 事实 / 推断 / 未知
- 事实：<可追溯观测>
- 推断：<基于信号的判断>
- 未知：<缺失指标、未演练项或数据缺口>

## 结论与后续
- 判定：<continue | hold | rollback-recommendation | rollback-executed | unknown>
- 回滚状态：<rollback_approved / rollback_executed / 恢复信号>
- 后续任务：<owner、验收信号、lifecycle-handoff 回执或待人工审批动作>
```

## 交付约束与权限边界

报告区分事实、推断和未知。读取生产指标必须已有授权且按脱敏范围执行。不要读取生产凭据或客户原始数据，不自行发布、暂停流量、回滚、扩容、切流、恢复备份、修改阈值或通知客户；需要生产操作时把计划交给发布工程师，并为每个动作单独请求人工审批。发布后验证不替代 QA、安全审查或事故学习。

## 以下情况停止并询问人工

- 产物 digest 不一致、缺少发布前基线、或读取指标需要未授权凭据/未脱敏客户数据。
- 信号越界需要执行回滚、切流、扩容、恢复备份或修改告警阈值。
- SLO 目标、RPO/RTO 或降级接受度需要产品或值班负责人拍板。
