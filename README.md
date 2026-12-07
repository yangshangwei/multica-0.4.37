<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg">
  <img alt="Multica Enhanced" src="docs/assets/logo-light.svg" width="52">
</picture>

# Multica Enhanced

**面向团队协同与企业级自托管的 Multica 增强版**

基于 [Multica](https://github.com/multica-ai/multica) 深度演进的开源 AI 智能体协作工作空间——保留原生多智能体看板与 26 种 Agent CLI 驱动能力，并围绕**跨工作空间协作、研发流程治理、统一能力市场、平台级后台管理、以及内网/离线交付运维**进行系统性增强。

[![CI](https://github.com/yangshangwei/multicaEnhanced/actions/workflows/ci.yml/badge.svg)](https://github.com/yangshangwei/multicaEnhanced/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/yangshangwei/multicaEnhanced?style=flat)](https://github.com/yangshangwei/multicaEnhanced/releases)
[![Stars](https://img.shields.io/github/stars/yangshangwei/multicaEnhanced?style=flat)](https://github.com/yangshangwei/multicaEnhanced/stargazers)
[![License](https://img.shields.io/badge/License-Multica_License-blue?style=flat)](LICENSE)

[核心增强](#核心增强特性) · [原生能力](#原生核心能力) · [快速开始](#快速开始) · [支持运行时](#支持的智能体运行时) · [文档导航](#文档导航) · [技术架构](#技术架构) · [本地开发](#本地开发)

</div>

<p align="center">
  <img src="apps/docs/public/images/docs/workspace-overview.webp" alt="Multica Enhanced 工作空间看板总览" width="100%">
</p>

---

## 为什么是 Multica Enhanced？

在多智能体研发实践中，单靠终端标签页各自跑 Claude Code、Codex 或 Cursor，很快会遇到上下文割裂、过程不可追溯、结果无人把关的问题；而当团队将 Multica 真正落地到生产与内网环境时，又会面临**跨团队派单与验收、需求准入分拣、企业级后台管控、以及无公网环境的离线部署升级**等现实挑战。

**Multica Enhanced** 在完整承接 Multica 原生多智能体协作能力的基础上，聚焦以下场景做深做透：

- **人机协同与跨团队交付并重**：工作空间内由人与 AI 智能体协作推进研发，跨工作空间则通过独立协作空间完成清晰的派发、补充信息、交付与人工正式验收。
- **真正可控的团队治理与权限边界**：引入独立平台管理后台、安装实例与执行监控、告警与审计，严格隔离平台管理权与业务内容访问权。
- **开箱即用的内网 / 离线交付能力**：应用内嵌与版本同步的完整中文文档、离线升级打包脚本、桌面端内网下载与自动更新服务，不依赖外部云服务即可长期稳定运行。

---

## 核心增强特性

### 1. 跨工作空间协作与知识流转

针对多团队、多工作空间之间的工作交接，提供独立于单一工作空间的[**协作空间**](apps/docs/content/docs/collaboration.zh.mdx)：

- **独立协作入口与权限隔离**：提供“当前处理 / 我参与的 / 协作通知”专属视图；共享一条协作任务不会让参与者自动获得来源工作空间访问权。
- **零复制转派现有工作**：支持将普通任务、迭代内任务及待分拣任务直接**转为协作并派发**，保留原任务 ID、编号与链接，并在派发前执行整单资料共享核对确认。
- **闭环流转与人工正式验收**：完整覆盖发起、转交、**请求补充信息与正式交回**、参与者管理、按时间轴回看交接与操作记录、提交成果、发起人正式验收或退回修改。
- **个人 Agent 私有开发桥接（“用我的 Agent 处理”）**：当前处理人可在自己有权限的工作空间中创建关联普通开发任务，用自有 Agent 完成开发后，再选择性将结论与依据带回协作交付草稿，不暴露私有运行日志。
- **交接说明与任务经验沉淀**：支持维护跨轮次版本化[交接说明与协作知识](apps/docs/content/docs/collaboration-knowledge.zh.mdx)，将可复用结论审核沉淀到项目或工作空间。

### 2. 更完善的研发流程与工作台体验

- **分拣台（Triage）**：内置独立需求准入队列（见[分拣台说明](docs/triage.zh-CN.md)），支持审核、接纳、延后、拒绝、CSV 导入、配置分拣责任人，以及“接纳并派为协作”。
- **迭代管理（Iterations）**：规划工作周期、跟踪范围变更与执行进度，并统一处置周期内未完成任务。
- **双导航模式与个人工作台**：支持在**完整导航**与**精简导航**间切换，可在精简模式下自由搜索与固定常用入口（按服务器和账号保存偏好）；提供**我的任务**（全部 / 已分配 / 我创建的 / 我的智能体和 AI 小队）四维视图、评论 `/` 快捷操作，以及**桌面端 5 套皮肤外观**与完善的新手空态引导。
- **新建任务 AI“帮我完善”**：可选接入任意 OpenAI 兼容模型网关（`MULTICA_LLM_*`），在创建任务时流式优化需求描述并生成待澄清问题（见[服务端配置指南](docs/ai-instruction-optimization-setup.zh-CN.md)）。

### 3. 统一能力市场与内网资源分发

- **一站式能力市场**：在一个入口集中浏览与选用 **MCP、Skills、AI 小队模板、智能体模板** 四类能力，大幅降低团队复用门槛。
- **共享 MCP 与资源目录发布**：支持工作空间级共享 [MCP Server](apps/docs/content/docs/mcp.zh.mdx) 配置并按需分配给智能体；管理员可通过独立挂载卷发布与维护内网专属 Skill 模板与 MCP 目录（配套 [docker-compose.resource-publishing.yml](docker-compose.resource-publishing.yml) 与[资源发布说明](docs/admin-resource-publishing.zh-CN.md)）。

### 4. 企业级平台管理后台与多认证体系

- **独立平台管理后台（`/admin`）**：面向自托管密码部署提供 `super_admin` 与 `platform_observer` 双角色，与工作空间角色彻底分离（见[平台管理文档](apps/docs/content/docs/platform-administration.zh.mdx)）。
- **全域运维与治理能力**：支持账号/角色管理、受管安装实例与执行监控、停止/恢复接单、任务取消回执确认、故障告警（长时间排队、执行失败、在途执行失联）、系统健康度观测与可配置保留周期的审计日志。
- **灵活认证模式**：支持用户名密码登录、邮箱验证码、以及适用于隔离内网的**设备身份免登录模式**等配置（见[登录与注册配置](apps/docs/content/docs/auth-setup.zh.mdx)）。

### 5. 内网与离线交付全套方案

- **应用内嵌中文文档**：将 41 篇完整中文使用文档通过 `go:embed` 直接嵌入后端二进制，Web 与桌面端实时读取与当前服务端版本严格一致的文档，隔离内网零死链、无需额外部署文档站点（见[设计说明](docs/design/docs-in-app-design.md)）。
- **离线打包与平滑升级**：提供 [scripts/offline-bundle.sh](scripts/offline-bundle.sh)、[scripts/build-offline-upgrade.sh](scripts/build-offline-upgrade.sh) 与 [scripts/offline-upgrade.sh](scripts/offline-upgrade.sh)，支持无公网环境的 Linux Docker 服务端升级、镜像校验及首次超级管理员安全初始化（见[离线升级说明](docs/offline-upgrade.zh-CN.md)）。
- **桌面端内网分发与自动更新**：内置 Nginx 更新与下载服务方案（[docker-compose.desktop-updates.yml](docker-compose.desktop-updates.yml) + [scripts/desktop-updates.sh](scripts/desktop-updates.sh)），并支持按 Windows / macOS / Linux 分别配置内网 CLI 安装命令（见[桌面端内网更新手册](docs/desktop-intranet-update-runbook.zh-CN.md)）。

---

## 原生核心能力

在以上增强之上，本项目完整保留了 Multica 的全部核心工作流：

- **多智能体看板与项目管理**：像给同事派活一样把任务分配给 AI 智能体，支持状态流转、子任务、自定义属性、项目仓库与本地目录上下文绑定。
- **AI 小队（Squads）与自动化（Autopilots）**：支持多智能体按角色组队并由队长协调派发；支持按 Cron 或 Webhook 自动触发巡检、日报等周期性任务。
- **AI 对话（Chat）与审阅门禁**：随时与智能体发起私密对话；高风险操作支持人工审批，代码与交付物默认进入审核状态，经人确认后再合并上线。
- **完整执行可观测性**：记录每次工具调用、命令输出、时间戳报错与 Token 用量统计，支持失败自动重试与超时保护。
- **多端协同与消息渠道**：一套后端同时支持 Web、Electron 桌面端（macOS / Windows / Linux）、iOS 移动端与 CLI 守护进程；支持对接 GitHub / GitLab / Gitea / Forgejo 及 Slack / 飞书 / 钉钉 / 企业微信 / Telegram。

---

## 快速开始

跑智能体的执行机器只需提前安装并登录至少一个[支持的智能体 CLI](#支持的智能体运行时)（如 `claude`、`codex`、`cursor-agent` 等）；服务端不内置大模型，也不绑定单一厂商。

### 方式一：Docker Compose 自托管（推荐）

```bash
# 1. 克隆仓库并准备环境变量
git clone https://github.com/yangshangwei/multicaEnhanced.git
cd multicaEnhanced
cp .env.example .env

# 2. 按需编辑 .env（认证模式、域名/端口、数据库密码、JWT_SECRET 等）

# 3. 从源码构建并启动整套服务（PostgreSQL + Go 后端 + Next.js 前端）
make selfhost-build
# 或直接执行：
# docker compose -f docker-compose.selfhost.yml -f docker-compose.selfhost.build.yml up -d --build
```

验证服务就绪状态：

```bash
curl -s http://localhost:8080/readyz
# 期望返回：{"status":"ok","checks":{"db":"ok","migrations":"ok"}}
```

> 详细自托管配置（反向代理、Kubernetes Helm Chart、密码模式、平台后台、内网免登录、安全加固）请参阅 [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) 与 [docs/SELF_HOSTING_ADVANCED.md](docs/SELF_HOSTING_ADVANCED.md)。

### 方式二：内网 / 离线环境部署与升级

- **离线服务端安装包构建与升级**：参见 [docs/offline-upgrade.zh-CN.md](docs/offline-upgrade.zh-CN.md) 与 [docs/releases/v0.9.1-upgrade.zh-CN.md](docs/releases/v0.9.1-upgrade.zh-CN.md)
- **内网桌面端下载页与自动更新服务**：参见 [docs/desktop-intranet-update-runbook.zh-CN.md](docs/desktop-intranet-update-runbook.zh-CN.md)
- **内网 MCP 目录与 Skill 模板发布**：参见 [docs/mcp-intranet-setup.md](docs/mcp-intranet-setup.md) 与 [docs/admin-resource-publishing.zh-CN.md](docs/admin-resource-publishing.zh-CN.md)

### 方式三：本地开发环境一键启动

详见下方[本地开发](#本地开发)或 [docs/RUNNING.zh.md](docs/RUNNING.zh.md)。

---

## 支持的智能体运行时

本地守护进程（Daemon）自动探测并驱动你本机已安装、已登录的 **26 种**智能体 CLI，切换工具只需在界面下拉选择：

| 提供方 | CLI 命令 | 提供方 | CLI 命令 |
| --- | --- | --- | --- |
| Claude Code | `claude` | OpenAI Codex | `codex` |
| Cursor Agent | `cursor-agent` | GitHub Copilot CLI | `copilot` |
| OpenCode | `opencode` | OpenClaw | `openclaw` |
| Antigravity | `agy` | Hermes | `hermes` |
| Pi | `pi` | Oh-My-Pi | `omp` |
| Kimi CLI | `kimi` | Kiro CLI | `kiro-cli` |
| Qwen Code | `qwen` | QwenPaw | `qwenpaw` |
| Qoder CLI | `qodercli` | Qoder CN CLI | `qoderclicn` |
| CodeBuddy | `codebuddy` | Trae CLI | `traecli` |
| DeepSeek Harness | `dsh` | MiniMax Code | `mcode` |
| DevEco Code | `deveco` | 华为云 CodeArts | `codearts` |
| Grok | `grok` | Reasonix | `reasonix` |
| Dim | `dim` | ZeroClaw | `zeroclaw` |

各工具的会话恢复、MCP 托管与 Skill 注入差异见[工具支持范围说明](apps/docs/content/docs/providers.zh.mdx)。

---

## 文档导航

| 主题 | 文档入口 |
| --- | --- |
| **功能全景与使用指南** | [功能总览与入口](apps/docs/content/docs/feature-overview.zh.mdx) · [核心概念](apps/docs/content/docs/concepts.zh.mdx) · [上手教程](apps/docs/content/docs/tutorial.zh.mdx) |
| **跨空间协作与研发流程** | [协作空间](apps/docs/content/docs/collaboration.zh.mdx) · [协作上下文与知识](apps/docs/content/docs/collaboration-knowledge.zh.mdx) · [分拣台说明](docs/triage.zh-CN.md) · [迭代管理](apps/docs/content/docs/iterations.zh.mdx) |
| **智能体、能力市场与辅助** | [智能体](apps/docs/content/docs/agents.zh.mdx) · [AI 小队](apps/docs/content/docs/squads.zh.mdx) · [MCP 配置](apps/docs/content/docs/mcp.zh.mdx) · [Skills](apps/docs/content/docs/skills.zh.mdx) · [“帮我完善”LLM 配置](docs/ai-instruction-optimization-setup.zh-CN.md) |
| **自托管与企业治理** | [自托管指南](docs/SELF_HOSTING.md) · [高级配置](docs/SELF_HOSTING_ADVANCED.md) · [平台管理后台](apps/docs/content/docs/platform-administration.zh.mdx) · [安全模型](apps/docs/content/docs/security-model.zh.mdx) |
| **内网运维与离线升级** | [离线升级手册](docs/offline-upgrade.zh-CN.md) · [桌面端内网更新手册](docs/desktop-intranet-update-runbook.zh-CN.md) · [后台资源发布](docs/admin-resource-publishing.zh-CN.md) · [内网 MCP 配置](docs/mcp-intranet-setup.md) |
| **客户端、CLI 与排障** | [桌面应用](apps/docs/content/docs/desktop-app.zh.mdx) · [CLI 与守护进程手册](docs/CLI_AND_DAEMON.md) · [环境变量参考](apps/docs/content/docs/environment-variables.zh.mdx) · [故障排查](apps/docs/content/docs/troubleshooting.zh.mdx) |
| **产品愿景与开发贡献** | [愿景](docs/VISION.zh.md) · [本地启停指南](docs/RUNNING.zh.md) · [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) |

---

## 技术架构

```text
        Web  ·  桌面端 (macOS / Windows / Linux)  ·  iOS
                             │
                             ▼
   ┌──────────────┐   ┌──────────────┐   ┌──────────────────┐
   │   Next.js    │──>│   Go 后端    │──>│   PostgreSQL     │
   │    前端      │<──│  (Chi + WS)  │<──│   (17)           │
   └──────────────┘   └──────┬───────┘   └──────────────────┘
                             │  WebSocket 实时调度与状态同步
                      ┌──────┴───────┐
                      │ 本地守护进程 │  运行在你的电脑或服务器，代码不出内网
                      └──────┬───────┘
                             │  拉起执行
                      ┌──────┴───────────────────────────────┐
                      │  Claude Code · Codex · Cursor · …    │
                      │         （26 种智能体 CLI）          │
                      └──────────────────────────────────────┘
```

| 层级 | 技术栈 | 目录 |
| --- | --- | --- |
| Web 前端 | Next.js 16（App Router） | [`apps/web/`](apps/web/) |
| 桌面端 | Electron（复用共享视图包，内置守护进程） | [`apps/desktop/`](apps/desktop/) |
| 移动端 | Expo / React Native（iOS） | [`apps/mobile/`](apps/mobile/) |
| 文档源码 | Fumadocs（同时嵌入后端提供内网文档） | [`apps/docs/`](apps/docs/) |
| 共享前端包 | React Query + Zustand + shadcn/Base UI | [`packages/core/`](packages/core/) · [`packages/ui/`](packages/ui/) · [`packages/views/`](packages/views/) |
| 后端与 CLI | Go（Chi Router、sqlc、gorilla/websocket） | [`server/`](server/) |
| 数据库 | PostgreSQL 17（`pgcrypto` + `pg_trgm`） | [`server/migrations/`](server/migrations/) |
| 部署与脚本 | Docker Compose、Helm Chart、离线打包与更新脚本 | [`deploy/`](deploy/) · [`scripts/`](scripts/) |

---

## 本地开发

**环境要求**：Node.js 22+ · pnpm 10.28.2 · Go 1.26.6 · Docker

```bash
# 一键初始化环境、拉起数据库、跑迁移并启动前后端
make dev

# 常用开发与验证命令
make up C=api,web,desktop   # 按需启动指定服务（api / web / desktop）
make status                 # 查看当前运行中的本地服务
make down                   # 停止本地进程（保留数据库）
make check                  # 运行全量检查（typecheck / lint / TS & Go 测试）
```

完整的本地开发说明、worktree 多实例支持与代码规范请参阅 [docs/RUNNING.zh.md](docs/RUNNING.zh.md)、[CONTRIBUTING.md](CONTRIBUTING.md) 与 [CLAUDE.md](CLAUDE.md)。

---

## 致谢与开源协议

- **上游致谢**：本项目基于开源项目 **[Multica](https://github.com/multica-ai/multica)** 构建并持续增强，衷心感谢 Multica 团队及开源社区的开创性工作。
- **开源协议**：遵循 **[Multica License](LICENSE)**（包含完整 Apache License 2.0 条款，以及关于托管服务、商业嵌入与品牌标识的附加条件）；版权与署名说明详见 [NOTICE](NOTICE)。
- **社区与安全**：参与贡献请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；如发现安全漏洞，请通过 [SECURITY.md](SECURITY.md) 中的私密渠道向我们报告。
