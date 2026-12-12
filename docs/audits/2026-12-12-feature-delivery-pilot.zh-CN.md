# 特性交付小队第一批试点记录

2026 年 12 月 12 日 · 普通事项 · 特性交付小队 · 单项目试点

**当前状态**　代码已在隔离环境验证，尚未部署，也没有为任何实际项目开启。试点解决审查后的接续，并记录本地工作树交付版本。最终验收仍需授权人核实。

## 本批结果

| 同一特性 | 先前每次所需人工接回 | 开启试点的隔离回放 | 终点 |
|---|---:|---:|---|
| 首次审查通过 | 1 次 | 10 次运行，人工接回 0 次 | 队长可提审 |
| A 被拒绝，返修 B，再测和复审 | 2 次 | 10 次运行，人工接回 0 次 | 队长可提审 |

新增的[处理函数回归](../../server/internal/handler/squad_feature_delivery_flow_test.go)覆盖两条路径，脚本分别扮演队长和各位成员。受限审查评论本身保持静默。执行结束后，平台另发一条要求原队长核实的系统记录。拒绝、通过、无结果和最终失败都不会自动把事项改成待审或完成。

补充对照覆盖需求、设计、实现、测试、审查和人工验收。实验在首次领取前绑定临时项目并开启试点。每次委派都核对带幂等键的回执、目标成员和实际执行 ID。如果审查结束后队长没有接续执行，实验立即判为失败。带幂等回执的正常组每次 11 个执行，返修组每次 17 个执行，各 10 次均为零次人工接回。该组最后由脚本模拟人类写入完成。两种实验都未调用真实模型。关闭试点重放全部 44 个席位，回复后接续 33 个、完成后接续 3 个、没有自动接续 8 个，与原记录一致。

## 启用前核对

1. 选择一个开发项目，确认事项分配给内置 `feature-delivery` 小队，原队长来自 `feature-delivery-lead`，实际受派的是 `code-reviewer` v2 或更高的受限实例。仅名称相同无法证明身份。原始发起人须仍可调用相关智能体。
2. 更新服务端及用于本地工作树的 daemon。所有服务端副本的 `FF_FEATURE_DELIVERY_REVIEW_PROJECT` 使用同一个项目的规范小写 UUID。取值为空、布尔值或百分比不会开启试点。[开关解析](../../server/internal/featureflags/keys.go#L57)只选择一个项目。
3. 验证一次正常和一次返修。确认审查评论没有自己触发执行，结束后原队长各有一次有效接续。撤销权限、替换队长或取消事项后，原队长不应继续。缺结果时先查证，不得直接通过。
4. 对本地工作树执行，使用现有 CLI 的 `multica issue timeline <事项编号> --action task_completed --output json`。以执行 ID 和实现者识别正确的完成记录，在 `details.local_worktree_candidate` 中读取 `base_commit`、`commit` 和 `tree`。同时核对对应仓库和候选可取回性。不要把最近一次任意角色的执行当作当前实现。
5. 出现重复接回、错误归属或不一致时，移除所有服务端副本的开关配置并重新加载服务，保留既有记录，由有权人员接回。关闭开关不会撤销已执行的操作，也不会清除已存的 Git 标识。

## 保护范围

- [回传实现](../../server/internal/service/security_squad_return.go)复用已存在的系统记录、去重和恢复扫描。试点审查成功或最终失败的 daemon 回调在同一事务记录执行终态和待接续信号。写入回滚时回调返回失败，允许重试。若提交后确认丢失，扫描可从已提交的记录继续。已有重试时不提前催办，打开试点不会补派历史完成回调。
- [本地 Git 最终化](../../server/internal/daemon/execenv/local_worktree.go#L1561)校验实际分支、基线及文件树。内容未变、失败或没有保留分支时不产生候选。新版 daemon 的可选标识随任务结果保存，覆盖所有使用该执行模式的项目。项目开关控制额外的[事项时间线投影](../../server/cmd/server/activity_listeners.go#L313)和特性交付审查回传。时间线只增加执行 ID 和三项 Git 标识，不附本地路径、分支名或输出全文。
- 版本记录来自 daemon，服务端校验格式。它无法单独证明远端可取回、CI 运行、QA 实际检出或人类已经验收。事件监听器生成时间线摘要，原始执行结果才是持久记录。时间线没有候选时应查原始执行与实际 Git 状态。
- 仍需完成的工作有 QA 和审查对同一候选的强制校验、换版后旧证据失效、未关闭必改项与无授权自验的事务拦截，以及普通成员只留进度时的缺证接续。未扩大到其他小队，未更改角色提示词或已有项目的完成策略。

## 回归入口

数据库测试分别使用独立、已迁移的临时库。下面的选择器可传给对应包的 `go test -count=1 -race -run`。请勿在实际开发库、共享库或生产库执行测试初始化。

| 包 | 选择器 |
|---|---|
| `./internal/handler` | `^Test(FeatureDeliveryFlow_\|CompleteTaskLocalWorktreeCandidate\|CompleteTaskCallbackWithNUL\|TaskCapability\|SecurityRemediationFlow_)` |
| `./internal/service` | `^Test(FeatureReviewReturn\|SecurityReviewer\|SecurityReturnGuard\|.*DelegatedFailure\|CompleteTask_AlreadyFinalized\|FailTask_AlreadyFinalized)` |
| `./cmd/server` | `^Test(TaskCompletionActivityWorktreeCandidate\|Activity)` |
| `./internal/daemon` | `^Test(ReportTaskResult\|RunTaskWorktree)` |
| `./internal/daemon/execenv` | `^Test(Finalize\|PrepareLocalWorktree\|BranchRecord\|IsolatedPrepare)` |

主要故障注入见[事务回滚和提交确认丢失](../../server/internal/service/feature_review_return_test.go#L166)、[完成回调重放](../../server/internal/handler/local_worktree_candidate_test.go#L13)和[时间线字段边界](../../server/cmd/server/activity_worktree_test.go#L17)。
