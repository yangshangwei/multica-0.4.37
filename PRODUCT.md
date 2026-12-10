# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **核心用户**：研发与产品小团队成员（工程师、负责人、工作空间管理员），在日常需求推进、开发交付与问题排查中同时与人类同事及 AI 智能体协作。
- **跨空间协作者**：跨工作空间参与单条协作任务的其他账号成员，仅拥有被共享任务的协作范围权限，不自动加入来源工作空间。
- **平台管理员**：负责内网或私有化部署环境下账号、运行时、告警与审计治理的运维/管理员角色（独立于工作空间管理员）。

## Product Purpose

Multica 是一个面向团队的 AI 原生任务管理与人机协作平台。它将智能体（Agent）和 AI小队（Squad）作为一等任务负责人纳入日常工作流——可以认领任务、在评论中协作、驱动状态流转、调用绑定工具（MCP / Skills）并在本地或托管运行时中执行——让团队在一个工作台中完成需求分拣、任务推进、人机执行、高风险审批与跨工作空间交付验收。

## Positioning

- **人机同权的任务协作模型**：智能体与 AI小队不是外挂聊天框，而是与人类成员并列的任务负责人与协作者，区分“任务归谁负责”和“请谁处理这一条输入”，并清晰区分执行结束、任务完成与交付验收。
- **双工作范围隔离**：通过「工作空间（团队内任务、资源与配置）」与「协作空间（跨工作空间任务转交、上下文与知识沉淀）」实现最小权限边界，共享协作任务不泄露来源工作空间。
- **本地/内网运行时可控执行**：通过守护进程（Daemon）连接执行电脑上的 AI 编程工具，结合自治等级、Access 范围与人工审批门槛，满足团队与内网环境对可控性和安全性的要求。

## Operating Context

- **多端协同**：Web（Next.js）与桌面应用（Electron，含工作空间标签页、账号协作入口与内置守护进程）共享 `packages/views`、`packages/ui` 与 `packages/core`；CLI 提供终端操作；独立 iOS 应用（`apps/mobile`）仅复用 `@multica/core` 类型与纯函数。
- **日常高频工作流**：
  - **工作管理**：任务（Issues / 我的任务）、项目与项目资源、分拣台（Triage）、迭代（Iterations）、评论讨论与子任务拆解。
  - **人与 AI 协作**：智能体与 AI小队配置、AI 对话、快捷操作、高风险动作人工审批、自动化（定时/Webhook）。
  - **统一收件箱**：聚合工作空间消息（打开即已读，支持筛选、延后提醒、归档与批量操作）与协作消息（需主动标为已读）。
  - **能力与运行时**：Skills、MCP、能力市场模板、运行时状态与用量统计、代码仓库集成（Git / PR / MR）。
- **版本与部署差异**：已安装的桌面端可能连接更新版本的后端；内网环境下的部分可选入口（插件、计费等）受部署开关与内网可达性约束。

## Capabilities and Constraints

- **国际化与术语唯一权威**：界面仅维护英文（`en`，默认及回退语言）和简体中文（`zh-Hans`）。命名、术语与中文文案必须遵守 `apps/docs/content/docs/developers/conventions.zh.mdx`（日常词完整译为中文：`issue`→任务、`workspace`→工作空间、`project`→项目；专有词与 schema 标识符如 `skill`、`MCP`、`todo`、`in_progress` 保留英文）。
- **运行时名称约束**：用户可见界面禁止直接渲染 `AgentRuntime.name` 原始技术名，必须使用共享显示 helper（`runtimeDisplayLabel` / `runtimeDisplayName` / `runtimeRowLabel`）。
- **跨端架构边界**：Web 与 Desktop 的共享业务逻辑与视图必须沉淀在 `packages/core`、`packages/ui`、`packages/views`；`packages/views` 不得直接依赖 `next/*`、`react-router-dom` 或直接定义 Zustand store。
- **高风险操作边界**：高风险动作必须由人审批，且批准本身不直接替用户静默执行命令；跨工作空间协作严禁越权暴露来源工作空间内容。

## Brand Commitments

- **产品名称**：Multica
- **产品语气与文案风格**：清晰、直接、务实、面向工作任务，具体规范见 `apps/docs/content/docs/developers/conventions.zh.mdx`。

## Evidence on Hand

- 产品功能总览与各模块用户指南：`apps/docs/content/docs/`（如 `feature-overview.zh.mdx`、`inbox.zh.mdx`、`collaboration.zh.mdx`）。
- 代码规范、术语表与中文文案指南：`apps/docs/content/docs/developers/conventions.mdx`、`apps/docs/content/docs/developers/conventions.zh.mdx`。
- 仓库架构与工程约束：`CLAUDE.md`、`AGENTS.md`。
- 已有表面简报：`packages/views/.impeccable/surfaces/`。
- **未提供证据（禁止编造）**：对外客户案例、用户证言、第三方基准评测数据或公开定价承诺均不在本仓库中，后续工作不得虚构。

## Product Principles

1. **工具退居任务之后**：产品界面服务于高频操作与决策，优先保障信息扫读效率、结构可预测性与跨页面一致性，不以装饰性元素干扰工作流。
2. **权限与范围边界清晰可见**：始终让用户明确当前处于工作空间还是跨空间协作、任务归谁负责、智能体拥有何种自治与审批边界。
3. **跨端同源、前后端容错**：Web 与 Desktop 保持一致的交互心智与共享实现；界面必须优雅容错可选字段缺失、功能开关关闭及离线/受限运行时状态。
4. **控制权归于人**：自动执行、自动流转与批量操作必须透明、可追踪、可审批或可撤销，绝不替用户做静默的高风险决定。

## Accessibility & Inclusion

- 支持键盘导航与快捷键操作，维护清晰合理的焦点顺序与返回焦点恢复（如列表/详情切换、弹窗与抽屉关闭）。
- 兼容桌面端精细指针（`pointer: fine`）与触控/窄屏环境（`pointer: coarse` 最小可点击热区与紧凑单栏钻取布局）。
- 保障中英文双语下的文本截断、换行与布局稳定，避免硬编码宽度导致翻译溢出。
