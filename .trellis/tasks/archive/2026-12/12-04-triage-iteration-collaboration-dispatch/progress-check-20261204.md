# 2026-12-04 进度核查

本次只核查已有任务、代码、上一会话及落盘测试结果，没有重跑产品测试或修改产品代码。

## 当前状态

- 正式任务 `in_progress`，用户的“批准”已记录在 task.json；不需要新建任务或重新批准实施。
- 实施目录：`/Users/artisan/.codex/worktrees/triage-collaboration-dispatch/multica-0.4.37`。
- 分支：`codex/triage-collaboration-dispatch`；HEAD 仍为基线 `1896a718123926034c34ca1e1c38fff012854227`，基线后提交数为 0。
- 核查时该目录有 280 个未提交路径，其中包含 69 文件的既有依赖基线及任务资料，不能全部算成本任务新实现。
- 上一会话最后状态为 systemError，最新一轮 failed；中断前完成了第三轮 Web/Desktop 构建，未找到此后端到端重跑通过的证据。

## 工作包

| 工作包 | 核查结论 |
| --- | --- |
| W0 规划与原型 | 方案、业务决策、接口合同及实施批准已完成；原型 70 项历史断言仅是原型证据。 |
| W1 后端 | 独立发起人、原位转换、分拣接纳、附件分批准备/恢复、保留文件防旁路、普通写入隔离已有实现；定向测试通过，组合回归与完整竞争矩阵尚待验收。 |
| W2 Core | 严格解析、发送前持久化、原请求恢复、身份隔离及全局转换浮层已有实现；全量测试报告通过。 |
| W3 共用入口 | 普通/迭代任务转换、分拣接纳并派发、迭代新建协作入口已有首轮接线，不能据此判定全部流程通过。 |
| W4 集成验收 | 进行中；最新 Web/Desktop 端到端运行失败，最后修正后的构建尚待重跑。完整三入口、正式交付、通知/计数、旧版双向兼容及最终文档规范仍待完成。 |

## 已核对的历史证据

相对路径均以实施目录为准；下面是读取原始结果后的历史结论，不是本次新运行。

- `research/client-verification/core-tests.json`：360 个实际测试文件、4,992 个测试全部通过，0 failed/skip；JSON 的 suite 计数包含嵌套 suites，不把 974 当文件数。四个 conversion 测试文件合计 31 项通过。
- `.artifacts/dispatch-implementation/conversion-boundary-r03.jsonl`：14 个顶层测试及 12 个子用例通过，包结果 pass，覆盖恢复/撤权/附件批量边界。
- `conversion-commit-r03.jsonl`：6 个顶层测试及 13 个子用例通过，包结果 pass，包含原位转换、35 文件原子绑定/回滚与归属。
- `initiator-service-r04.jsonl`、`initiator-handler-r02.jsonl`、`initiator-migration-r01.jsonl`：均有包级 pass。
- `conversion-http-journey-r03.jsonl` 与 `e2e-api-r03.log`：对应 HTTP 集成与真实 API 回执/失权用例通过。
- `views-lint-r02.log`：0 errors、28 warnings；并非零告警。Web/Desktop 第三轮构建日志结束于成功输出。
- 既有失败日志原样保留；不能把不同轮次、不同包及子用例数字相加宣称整体通过。

## 直接续做点

1. Web 最近的 `e2e-web-r04.log` 未看到“Dispatched as collaboration”成功标题。其后转换面板已迁至全局宿主，且 Web 第三轮构建晚于失败运行；先用最新产物重跑，确认是否解决重分类导致的面板卸载，再决定是否补修。
2. Desktop 最近的 `e2e-desktop-r01.log` 在定位任务操作按钮时超时。不要预判为产品按钮缺失；先检查真实 Electron 路由、页面与定位依据，再修复并复验。第三轮 Desktop 构建晚于此失败。
3. 当前 `e2e/collaboration-conversion.spec.ts` 仅有 Web/Desktop 普通任务转换和一项 API 场景；分拣入口、迭代新建、正式交付等仍需补齐实际验收。
4. 继续执行已批准 W1–W4 的组合测试、剩余并发/旧写入隔离、通知与统计、真实平台和兼容性门，再同步 specs/docs、独立检查并整理提交。
5. 重启或测试前重新核对任务专属进程、数据库分配与产物身份。沿用隔离环境规范，不连接共享部署或把旧进程视作最新产物。
