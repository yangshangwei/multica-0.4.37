# 分拣台快捷确认验收记录

日期：2026-12-06。本次接续沿用已批准的「快捷确认」方案及 R1–R9、AC01–AC19、D1–D6，没有重新建档或改变业务范围。

## 当前结论

D1–D5 实现完成，D6 的独立审查、生产 Web、原生 Desktop、TypeScript 全量回归和静态检查已经通过。当前接续复核再次通过 core 140 条、views triage 230 条测试。全量 Go 的常规包通过，最终 Agent 包出现一条未修改的启动计数测试失败；该测试单独连续 3 次复跑通过。保留首轮失败，不宣称全量 Go 全绿。产品源文件与已验收快照逐一一致。

## 交付行为与代码范围

- `packages/core/triage/`：默认选择与来源、项目代际、原成员保留、显式清空；只读查询区分可分派与可执行。
- `packages/views/triage/`：首屏执行者选择、项目默认提示、明确改派、折叠任务安排及两个接受按钮；同步提交锁、原意图重试、原动作恢复与过期回调隔离。
- `packages/core/api/client.ts`：为本入口读取智能体、小队和环境时显式传递工作区与取消信号；保留其他调用方行为。
- `packages/views/iterations/iteration-assignment.tsx`：提交期间禁用真实迭代控件并关闭弹层。
- 中英文 triage locale、现有中文用户指南及生成文档、前后端规范同步；仓库没有英文 triage 指南源文件。
- 新增真实 Web/Electron 验收及已有 Go 恢复测试扩展；没有新增依赖、数据库字段或后端产品实现。

复用与简化：执行预检集中到 core，历史与详情共用执行状态呈现，日期工具移到既有 triage 工具模块，避免重复预检及从创建界面导入整套组件。不改变全局负责人选择器行为。

## 验收标准与证据

| 标准 | 验证内容 | 证据 |
| --- | --- | --- |
| AC01 | 可见的智能体/小队选择框、真实选项选择 | executor-picker 组件测试；Web/native 真实选择路径 |
| AC02 | 原成员带入可用项目默认，显示改派，打开零写入 | core context、execute-form、Web/native 默认场景 |
| AC03 | 保留原 AI 与已应用默认；失效身份显式处理 | executor-selection、execution-context、execute-form |
| AC04 | 离线默认不改选第二项，手动选择后更新 | execution-context；Web/native 实际切换与队列目标 |
| AC05 | 慢默认查询不覆盖用户选择或清空 | triage-quick-confirm-races 真实 Query/Picker |
| AC06 | A→B→A、工作区与任务切换不串值/回调 | reducer、context、races 与 action-dialog |
| AC07 | 离线目标可仅接受，队列数量零 | Web/native 真实 API 与队列表计数 |
| AC08 | 原成员保留/恢复；清空完整身份 | reducer、execute-form、dialog payload |
| AC09 | 已删除/归档/无权目标显式修复 | execution-context、executor-picker、execute-form |
| AC10 | pending/paused/placeholder/error/撤权不就绪 | execution-context 与 dialog 冲突刷新测试 |
| AC11 | 私有环境不可见仍保留合法在线调用 | execution-context 私有环境测试 |
| AC12 | 小队仅以本次负责人判断，不升级为全员健康门槛 | execution-context 小队负责人测试 |
| AC13 | 环境/资源失败不阻止合法仅接受 | execution-context、dialog 与 Web/native 离线接受 |
| AC14 | 折叠不丢字段；校验展开且聚焦 | execute-form 真实字段、execution-preview 优先级/日期测试 |
| AC15 | 未来日期仍是计划；两按钮请求语义正确 | Web/native 日期持久化、界面时间提示与 action payload |
| AC16 | 共享锁与原 request_id 重放，改变意图生成新 ID | dialog；Web 丢响应、跨按钮重复点击与队列计数 |
| AC17 | pending/queued/failed 区分，原动作恢复与上下文冲突出口 | execution-status、Go 首次恢复/重复恢复、Web/native 原动作重试 |
| AC18 | 普通接受/批量/创建不继承新默认、不自动执行 | 现有 views 全量 triage、Web 基础场景、Go ordinary acceptance |
| AC19 | 中英文、键盘/Escape/焦点、320px Web 与 680px Electron | production Web 22 项、native 3 项及实际截图 |

## 验证汇总

| 检查 | 结果 | 记录 |
| --- | --- | --- |
| 首轮 core/views 基线 | 108 / 198 条通过 | research/verification-setup.md |
| 独立审查 | 两处恢复缺陷已修复，复核通过 | research/independent-check.md |
| 全库类型、lint、UI exports | exit 0 | research/isolated-static.json |
| 非 Mobile 的全量 TS 测试 | 5 包、1,160 文件、14,891 条通过（2 包使用缓存） | research/isolated-ts-tests.json |
| 生产 Web | 22/22，零跳过、零重试 | research/web-acceptance.md |
| 原生 Desktop | 3/3，零跳过、零重试 | research/native-acceptance.md |
| 定向 Go triage | exit 0，含首次启动恢复与幂等 | research/isolated-go-triage.json |
| Go vet | exit 0 | research/isolated-go-vet.json |
| 全量 Go | exit 1；仅 Agent 初始化重试计数断言失败，目标测试连续 3 次复跑通过 | research/go-final-assessment.md |
| 本轮定向复核 | core 140、views 230 条通过 | research/continuation-check.md |
| knip | 非零；489 个已有报告路径，本功能路径为零 | research/knip-assessment.json |

## 验收绑定与保留边界

已验收工作树：`codex/triage-quick-confirm`，基线 `9392af1befc286394c8259d327e75eeac598b4e6`。38 个功能文件的内容匹配 `research/final-feature-source.json`。主目录 37 个文件完全一致；`api/client.ts` 另有其他任务的修改，仅提取本功能的已验证差异进入提交，不覆盖或夹带其他修改。

原始日志、失败尝试和完整截图保留在本任务 research；交付提交只保留规划、总结、摘要回执和代表性截图，避免把多轮重复图片和日志放入版本历史。此前失败的测试设置修正见独立检查及 native 记录，不能把后续通过当成最初也通过。

限制：未执行 Mobile 原生验收、真实模型调用、安装包/更新器或生产 Main 生命周期验证；Electron 使用真实 renderer/preload/router 与禁止启动 daemon 的测试 Main。没有部署、发布或推送。knip 的既有问题保持可见；不以本次任务范围扩大为全库清理。
