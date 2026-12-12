---
name: multica-experience-validation
description: "验证关键用户路径的浏览器、跨端和可访问性证据，记录结果风险与缺口；缺少证据时标记 unknown。"
user-invocable: false
metadata:
  category: quality
  icon: globe
---

# 体验验证

## 何时使用

发布前后涉及关键用户路径、桌面/浏览器差异、可访问性或产品结果的变更时使用。它补充 QA 的回归门禁，不替代功能测试或产品验收。

## 工作方法

1. **固定测试上下文** — 固定仓库、候选提交与文件树、artifact、浏览器/客户端版本、视口、语言、测试数据、时间窗口和路径入口。
2. **端到端体验检查** — 按关键路径运行功能、键盘操作、焦点管理、语义与可访问性、响应式、错误恢复和跨端差异检查，保存脱敏截图、日志和可重放步骤。
3. **严格分级** — 把每项结果分成 `pass`、`fail` 和 `unknown`；没有可访问性结果、基线、覆盖缺口或真实环境时不得猜测。
4. **失败样例** — 关键路径截图通过但键盘焦点被遮挡，结论必须是 `hold`，并创建带路径和回归信号的修复任务。

## 结构化交接与门禁

- **候选交付门禁**：仅当本轮输入含 `Delivery verification target` 时，核对受测仓库、候选 commit 与 tree，按 `multica-working-on-issues` 同名小节在验证评论末尾追加一次 `multica-delivery` 结果块（使用稳定的必改项编号如 `E1`）；进度评论不附结果块。
- **产品结果交接**：涉及发布后产品结果基线与观察窗口验证时，按 `multica-working-on-issues/references/lifecycle-handoffs.md` 的 `governance`（`capability: product-outcome`，信号 `baseline` / `observation-window` / `observed-result` / `owner`）提交 `multica issue lifecycle-handoff` 或在评论中给出完整字段。

## 输出

```text
## 验证上下文
- 版本与产物：<候选 commit/tree、artifact、执行时间>
- 环境矩阵：<浏览器/客户端版本、视口、语言、脱敏测试数据>
- 关键路径入口：<路径列表与证据/截图链接>

## 体验与可访问性矩阵
- <路径/维度（功能/键盘/焦点/语义/响应式/跨端/产品结果）> — <pass | fail | unknown> — <可重放步骤或证据>

## 发现与结果风险
- <E1> — <路径与环境> — <must-fix | consider> — <最小复现、用户影响、负责人、回归验收信号>

## 覆盖缺口与结论
- 缺失材料：<标记为 unknown 的项目及补证任务>
- 门禁结论：<pass | hold | unknown> — <是否需要产品/发布人工审批>
```

## 边界与禁止事项

不读取生产凭据或客户原始数据，不执行生产操作，不修改代码或发布状态。不可复核的成功截图不是通过证据。

## 以下情况停止并询问人工

- 验证需要生产凭据、真实客户数据、外部账号或不可逆的用户通知。
- 真实浏览器或客户端环境不可用，且环境差异会实质改变体验结论。
- 关键路径失败、存在可访问性缺口或缺少产品基线，需要产品/发布负责人决定是否接受结果风险。
