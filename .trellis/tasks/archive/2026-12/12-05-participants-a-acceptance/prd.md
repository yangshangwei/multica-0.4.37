# T3：Web/Desktop 联合验收与交付

## Goal

交付父任务方案 A 的本切片；父任务最终规划已于 2026-12-05 获用户明确实施批准。完整产品需求以 `../12-05-collaboration-participants-a/prd.md` 为准。

## Dependency

T1 与 T2 已完成并形成稳定集成候选；可提前只读准备环境和用例。

## Coverage

全部 AC-01～AC-17 的集成证明；重点 PA-12、权限/恢复/焦点以及浏览器和原生证据边界。

## Requirements and acceptance

- [x] 复用现有真实邀请/移除 journey 和 TestApiClient，验证从页头发起操作的 API 与 UI 结果。
- [x] 统一调整已有 removeParticipantInUI 等旧 inline selector，不把同一选择逻辑复制到各个 suite。
- [x] 补充 1360/390/320px、200% 缩放、双语、浅深主题、20 人、长名、同名及不可用账号样例。
- [x] 覆盖浮层交接、Esc、焦点回收、失权、切换账号/任务/保留标签及 unknown 原请求恢复。
- [x] Electron 原生点击、Chromium DOM 点击、触控模拟和真实设备证据分别记录；无环境不算通过。
- [x] 用最终实现更新参与者相关规范和交付记录，主会话审核后收口父任务。

## Scope boundary

只修改本切片必要内容，沿用父任务 Out of scope。开始前必须阅读父任务 `design.md`、`implement.md` 和关联研究。本任务不扩大后端协议、角色体系或应用范围。

## Handoff

E2E 的精确命令和 prerequisite 以父 research/verification-plan.md 为准；不得把跳过的 password/native 用例计为通过。缺少必需验收证据时任务保持未完成。
