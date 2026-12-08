# 实现验证证据

日期：2026-12-08。验证基线 `f5f728d79` 加本次提交的工作区改动。环境 Darwin arm64、Go1.27.0、Node22.23.2、pnpm10.28.2、专属 pgvector/PostgreSQL17 容器。

## 测试安全与所有权

- 容器 `multica-failure-diagnostics-20261208` 仅供本任务，loopback 临时端口57722。
- 每个 DB 测试包使用新建并核对名称的数据库；凭证、随机 JWT、HOME 和 TMPDIR 仅在私有 `/tmp/multica-failure-diagnostics-20261208/` 中。
- fake CLI 全部临时创建；Go 运行入口使用 `scripts/go-test-with-agent-cli-guard.sh`。没有真实模型请求，没有用户账号、配置或 main-preview 数据库访问。
- 并发为主会话+最多1个子智能体。前端与后端实现线依次完成；外部消息、发布、部署均未执行。

## 已完成检查

| 检查 | 结果 |
| --- | --- |
| `go -C server test ./pkg/taskfailure ./pkg/protocol ./pkg/agent ./internal/daemon`（CLI guard，p1/parallel2） | 四包全通过；agent244.851s、daemon108.869s |
| 新诊断 protocol/adapter/daemon race | 通过 |
| handler 全量正常 + race | 各6114个命名测试/子测试通过、52跳过、0失败；正常4c42249b8c / race fa33b8c4c8（578.386s） |
| handler 诊断/source/transcript race | 13/13；81fd12383c |
| service 全量正常测试 | 3785个命名测试/子测试通过、18跳过、0失败；fba8925559 |
| service 快照/事务/迁移/重试 race | 13/13；4537adf55b |
| router WS/通知投影 | 9/9；f3ddb28f29 |
| `go vet -p 2 ./...` | 通过 |
| `pnpm typecheck` | 最终源码9/9任务通过 |
| `pnpm lint` | 最终源码6/6任务通过；既有warnings保留 |
| Core/Views 新功能与接线聚焦测试 | Core178、Views234通过，另取消接线23通过 |
| 首轮完整 TS | core5138、desktop1358、web324、docs64通过；views8280通过/9失败，见下文修复记录 |
| Web production / Desktop electron-vite 构建 | 最终修正后均通过 |
| `knip` | 非零，10个旧unused文件、1旧devDependency、6旧unlisted依赖，无新增项 |

## 跨层旅程

`e2e/agent-failure-diagnostics.spec.ts` 调用 test-owned fake CLI，经过真实 adapter、daemon HTTP Client、API、数据库及界面。测试预先分配任务状态，**不声称完整生产 daemon 调度循环验收**。Electron 使用真实 preload/renderer/router 和隔离 Main fixture，禁止启动用户 daemon。

已逐条通过：

- OpenCode 泛化错误、同输入 export 关联、明确 provider拒绝、快照落库、Web英文/Electron中文、模型修改与刷新不漂移、执行记录。
- Claude认证失败进入聊天；修改持久化来源归属后重新读取拒绝、详情清除、旧快照不能复制。
- Codex willRetry后成功无失败诊断；真正失败采用最后错误证据。
- CodeBuddy未知错误走通用基础提示；CLI完成但业务未创建任务仍显示 quick_create_failed正文和原输入，诊断为空不掩盖业务失败。

最终合并旅程 `e2e-accepted-03` 已在最终构建上重跑：4/4通过（40.1s），含打开收件箱后通过真实WS接收失效事件。截图：[Web英文](./screenshots/web-en.png)、[Electron中文](./screenshots/desktop-zh.png)。

## 失败记录与处理

- 首次Web构建因新import位于use client之前失败，已修复并重建通过。
- 两个新测试类型错误已修复，完整typecheck通过。
- 首轮views5个聊天文案回归已修复：保留平台专项恢复提示，共享未知降级；相关接线测试通过。其余4个无改动时间/焦点失败定向29/29通过。
- 第二轮views全量与构建并行时，两个无改动组件超出原5秒时限；已停止该轮，保留日志，独立定向复验4文件166项全部通过。未提高断言时限或修改产品行为来掩盖问题。
- handler首轮TMPDIR祖先组可写导致artifact初始化拒绝；新库改用私有`/private/tmp`路径后6114项全通过。没有放松secure-root校验。
- service全量首轮2984通过、6跳过、无断言失败，在10分钟Go默认总时限终止。新库30分钟总时限完整重跑3785通过、18跳过、0失败（1551个顶层测试通过）；项目正常入口本来使用40分钟。
- 新fixture的约束值、CLI输入结束方式和重复文本定位问题均已修正后逐条重跑。

## 验收映射

| AC | 主要证据 |
| --- | --- |
| 01–03 | protocol/taskfailure、agent/failure_diagnostic_test、真实fake CLI跨层旅程 |
| 04–05 | handler跨列表摘要、不可变事务测试、模型修改/刷新旅程 |
| 06–07 | 既有控制回归、Codex重试旅程、completed业务失败、unconfirmed/cancel UI接线 |
| 08–09 | handler来源矩阵/故障注入、当前权限UI测试、撤权复制拒绝旅程 |
| 10 | malformed/unknown-version core矩阵、旧callback、null历史及消息保留 |
| 11 | 服务端私有投影、所有字符串脱敏、固定复制字段、WS屏蔽 |
| 12 | OpenCode同环境argv/env/cwd、超量/超时/取消/后代回收fixtures |
| 13 | router ProjectOutbound与真实task failed广播投影 |
| 14–15 | Shared详情/执行记录失败状态、复制反馈、双语Web/Electron |
| 16 | daemon控制字段差分、service重试子执行与会话不变、取消/恢复既有测试 |

协议和维护边界见 [rollout.md](./rollout.md)。极端清理无法确认路径、Windows原生和真实CLI版本验证仍有明确限制；不将合成测试外推为生产发布许可。

所有任务测试进程已结束，API/Web/renderer已停止；专属数据库容器停止并保留可恢复数据。没有生产或用户数据库变更。修改范围见 [changed-files.md](./changed-files.md)。
