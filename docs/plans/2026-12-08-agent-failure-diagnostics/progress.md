# 实现与验证记录

基线：`f5f728d79`。工作目录保持原位；保留无关 `docs/research/`；不创建 Trellis 任务、不部署或发布。

## 2026-12-08

- 已读取 AGENTS.md、CLAUDE.md 和五份规划文档。Git 基线与规划一致；开始时仅规划目录、docs/research 未跟踪。
- 变更边界沿用 design.md：只添加诊断旁路、授权读取及共享展示；不改控制 error/failure_reason、自动重试、恢复和取消规则。
- D01：协议 DTO 与归一化 API 已固定；边界测试进行中。
- D02–D03：存储/服务/handler/router 单一负责人。
- D04–D07：协议/运行时/三个 adapter 单一负责人。
- D08–D10：core/views/schema/i18n 单一负责人。
- D11–D12：主会话负责环境、跨层验证、独立审阅与维护文档。
- DB 验证分配独立容器 `multica-failure-diagnostics-20261208`，每个 Go DB 包分配新库；不连接 main-preview。私有配置与原始日志放 `/tmp/multica-failure-diagnostics-20261208/`，不提交凭证。

上述为进度记录，不代表测试通过；最终命令、结果和剩余门槛在后续追加。

- 并发约束更新：用户确认账号总并发为 **2**。主会话加最多一个活动子智能体；已暂停后端、前端，先完成运行时，再顺序恢复后端、前端。不使用额外并行审阅代理。

## 首轮验证证据

- D01/D04–D07：protocol/taskfailure 全套、guarded Claude/Codex/OpenCode 回归、诊断 race、daemon 控制字段回归通过。原分类器未修改。
- 全量运行时包：taskfailure 0.413s、protocol 0.563s、agent 244.851s、daemon 108.869s，均通过。
- `pnpm typecheck`：9/9 任务通过；`pnpm lint`：6/6，通过但保留既有 warnings；`go vet -p 2 ./...`：通过。
- Web production build、Desktop electron-vite build：通过。首轮 Next 指令位置与测试类型错误已修复后重新验证。
- Core 新诊断测试：14/14；共享组件：7/7。完整 TS 回归 core 5138、Desktop 1358、Web 324、docs 64 通过；views 首轮 8280 通过、9 失败。其中 4 个无改动的时间/焦点失败定向 29/29 重跑通过；5 个聊天文案回归待前端修正。
- OpenCode 原问题：泛化 CLI 错误 → 当前输入唯一匹配的 export → 同环境 provider 明确拒绝 → daemon HTTP Client → API/DB → Web 英文与真实 Electron 中文，已通过；修改模型/刷新后历史快照保持不变。
- Claude：fake CLI 认证失败 → 聊天 → 诊断详情 → 撤销 chat 来源归属 → 读取拒绝、清除详情、禁止复制旧缓存，已通过。
- WS/router focused DB 检查通过。后端 focused source/terminal 回归进行中。
- 后端全量首轮因 TMPDIR 的组可写祖先目录被 artifact 安全校验拒绝而失败（不能称平台不支持；早先判断已纠正）。保持失败日志，改用本任务 `/private/tmp` 目录并在新库重跑；不改生产校验。
- `knip` 返回非零：列出 10 个既有 unused files、1 个既有 unused devDependency、6 个既有 unlisted dependencies；均不在本次新增代码。最终仍须检查新增问题。

原始日志在 `/tmp/multica-failure-diagnostics-20261208/`；不包含用户数据库或真实模型执行。后续验证应追加记录，不将本段视为最终验收。

## 最终前端与集成复验

- 已修复聊天专项文案回归、取消误显示诊断、展开重复摘要及收件箱列表旧摘要。Core178、Views234及最后chat23专项测试通过；此前受负载影响的4个旧UI套件独立重跑166/166通过。
- 最终root typecheck9/9、lint6/6、Web production build、Desktop electron-vite build均通过。
- 最终合并E2E4/4通过，覆盖三个首批CLI、一通用adapter、真实daemon HTTP Client、隔离DB、WS、Web/Electron、撤权和completed业务失败。
- Web英文与Electron中文截图已保存到screenshots/；视觉检查94/100，通过。
- handler全量正常6114通过/52跳过；当前全量race与service长测试仍进行中，完成结果见verification.md后续更新。

- handler全量race已完成：6114通过/52跳过，与正常运行命名数量一致，零失败；原环境失败已由新库完整重跑关闭。
- 最终4条E2E40.1s全部通过；已停止本任务API/Web/renderer进程，仅保留专属数据库容器供最后service测试使用。

## 与规划的最小调整

- 复用既有普通进程组/Windows Job回收机制。代码检查发现规划假设的“普通执行持久监管交接API”并不存在；确认失败时返回inconclusive且不继续探测，不虚报回收。没有为此扩展新的全局进程监管系统，极端无法确认回收路径保留为发布前风险。
- OpenCode resume与含CustomArgs/ExtraArgs执行保守禁用补充探测，避免错误复现环境或旧会话模型；结构化终态证据仍可用。
- D11通过真实adapter+daemon HTTP客户端+HTTP/DB+Web/Electron验证，预置任务running状态；没有把它称为完整生产daemon调度或安装包验证。
- 所有历史执行读取新增当前私有智能体门禁；旧conversion测试fixture改为原作者拥有历史智能体，保持合法访问与他人拒绝，未放松生产权限。

## 收尾

- service全量正常最终3785通过/18跳过，零失败；新库fba8925559，1551个顶层测试通过。
- D01–D10实现已完成，D11合成验收已通过，D12文档已完成。真实CLI、Windows原生及生产daemon完整调度不外推为已验证。极端OpenCode进程清理无法确认仍按维护说明保留风险。
- 没有提交、部署、发布或外部消息；未触及docs/research。主会话+最多1活动子智能体的总并发2约束已持续遵守。
- 已停止本任务API/Web/renderer；专属PostgreSQL容器停止保留数据，私有环境与原始日志保留供复核。

## 提交与推送

用户已授权提交并推送。提交前比对最终源码清单：业务源码与验证版本一致，仅规划状态文字发生调整；保留无关docs/research及本地忽略状态。真实UI图册使用隔离合成数据，额外发现的取消列表旧标签已记录在rollout.md。
