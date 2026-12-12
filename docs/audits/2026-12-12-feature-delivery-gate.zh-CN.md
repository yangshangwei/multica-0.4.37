# 特性交付小队 P0｜版本绑定与验收门禁

2026 年 12 月 12 日 · [上一批审查回传](2026-12-12-feature-delivery-pilot.zh-CN.md) · 本批已在隔离环境验证，未启用实际项目。

## 本次交付

受控项目的实现、QA、代码审查通过同一个事项串联。每份证据对应原始实现执行、仓库资源、基线、提交及 Git 文件树。队长可以按条件提审。进入完成状态时再次核对当前证据与实际授权。

| 情况 | 结果 |
|---|---|
| A 审查发现 F1，B 已有测试与审查通过，但未明确关闭 F1 | 拒绝提审。改需求说明也不会清掉历史必改项 |
| B 补齐 QA、独立复审销项、必需 CI 成功 | 允许队长提审。有权人可以验收 |
| B 提审后 PR 改为 C | 拒绝完成，保留待审记录 |
| A → B → A，最后一次 A 的提交号与第一次相同 | 实现执行 ID 不同，重新测试并复审 |
| QA 只写“通过”、仅有结束时自动补出的评论、缺检出凭据，或同 SHA 对应另一执行 | 无可用测试证据 |
| CI 必测项为 skipped、neutral、未结束、缺失、重复、过期，或同时关联多份有效 PR | 拒绝放行，需刷新或补齐实际检查 |
| 角色被移除、实际机器不匹配、daemon 不支持绑定 | 对应的领取、证据登记或验收被阻止 |
| 队长提前读完进度并退出，随后成员才报告终态 | 用平台信号再触发一次判断。不同 PR 头不能合并到同一次旧判断里 |

## 部署和回退

**只选择专用的软件开发试点项目。** 新门禁覆盖该项目的普通事项，包含人工创建、移动、批量和自定义状态类别。启用前要核对项目内未完成事项的用途，尤其是没有代码产物的普通事项。共享的人类协作工作流保留原有规则。未配置门禁的项目继续使用原有状态策略。

| 服务端配置 | 内容 |
|---|---|
| `MULTICA_FEATURE_DELIVERY_GATE_PROJECT` | 单个规范小写非零项目 UUID。省略、布尔值和通配符不启用 |
| `MULTICA_FEATURE_DELIVERY_GITHUB_REPOSITORY` | 与试点本地工作树对应的 GitHub 仓库，使用 `owner/repository` |
| `MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS` | 逗号分隔的实际检查名称，大小写精确匹配，不能为空 |
| `FF_FEATURE_DELIVERY_REVIEW_PROJECT` | 上一批独立回传与时间线开关。如需时间线显示交付标识，设为同一项目 UUID。只开这个旧开关不会强制验收 |

1. 先更新服务端和 daemon，确保所有写入副本配置一致。新 daemon 须声明 `local-worktree-v1` 对应的工作树能力和 `delivery-verification-v1` 验证能力。先验证本机已具备相应 Git 对象，再打开门禁。不应在旧写入进程仍服务请求时启用。
2. 项目绑定唯一一个工作树模式的本地目录资源。选择由内置特性交付队长负责的特性交付小队，确保实现、QA 和代码审查由不同身份担任且实际有权。实现结果必须能在该运行时取回。保留受限审查的 API 约束，不能用改名模拟模板身份。
3. 关联唯一有效的 GitHub PR，核对仓库及检查名。门禁要求当前 head、快照 head 和候选提交一致、快照完整且在 15 分钟以内。每个必需作业都要有详情链接及明确的 completed/success。缺任一 CI 配置无法放行。已启用原有 enforce 策略的项目继续满足原制品及授权要求。
4. 先用非生产样例走一次拒绝、返修、同版复测、复审和人工验收。检查服务端拒绝原因及原执行证据。版本绑定开始前已入队的旧执行不自动升级为有效证据。
5. 回退时先暂停试点的自动完成，核对尚未验收的候选和在途执行，再从所有服务端撤下新门禁配置。降级会恢复项目原有准入行为。不要把降级当作批准。历史执行结果保留，已绑定的旧工作不得在不同版本上继续。

## 角色与技能升级

[角色注册表](../../server/internal/service/builtin_agent_templates_roster.go)把实现者、特性队长升级至 v2，QA、代码审查员升级至 v3。[特性交付小队](../../server/internal/service/builtin_squad_templates/feature-delivery/INSTRUCTIONS.md)升级至 v2。测试报告与代码审查技能升级至 v3。队长每轮只选一人，缺人时请求人工协助。连续两次退回的升级要求属于角色决策规则。

[报告格式](../../server/internal/service/builtin_skills/multica-working-on-issues/SKILL.md#delivery-verification-target)集中维护。收到 `Delivery verification target` 时，在当前事项发一条明确的正式评论。QA 写实际命令、数量及覆盖，审查员按稳定编号列出必改与销项。角色发出的评论只表达结论，daemon 和 CI 分别提供独立的版本及检查依据。未绑定的普通任务不要求追加正式块。

旧副本不会被覆盖。测试先保留旧队长、小队和同名技能的定制内容，再通过现有条件更新接口模拟负责人确认后的合并，陈旧更新返回 409。实际工作空间没有执行批量合并。旧副本如不理解新格式，应在启用前核对，否则会因缺证而停下。

## 可核验的实现边界

- [委派与完成](../../server/internal/service/feature_delivery_binding.go)复用队列 context 和 result。服务器在委派时固定候选，领取、启动及完成时重新核对。只采信本执行实际作者发布的单条正式评论。版本未匹配、评论缺失、只有进度或晚到的兜底都不足以形成通过结论。
- [工作树](../../server/internal/daemon/execenv/verification_worktree.go)使用指定提交的独立临时检出。执行前后比对 HEAD、tree 和额外改动。检出失败不回退到默认分支。工作树被改动时保留现场。
- [版本判定](../../server/internal/service/feature_delivery_evidence.go)按实现执行的先后重建有效证据。新实现进入后旧测试和旧通过结论不再生效。事项描述、验收标准、项目、受派小队或目录资源变化也会改变检查范围。标题或排期调整不参与摘要。
- [状态准入](../../server/internal/service/feature_delivery_admission.go)在真实写入事务中核验权限、书面结论、成员资格与 [CI 快照](../../server/pkg/db/queries/feature_delivery.sql)。复用现有授权消费与重放路径，未引入新数据库表或新依赖。
- 该批次以单项目、单本地资源、单 GitHub 仓库为限。验证不自动推送代码，也不保证跨主机取回。CI 使用已入库快照，无法证明尚未同步的远端变化。运行前后哈希一致不证明期间从未临时切换，QA 报告中的命令及计数也不等于命令执行轨迹。人工需核对检查来源、验收项覆盖和完整差异。

## 验证记录

[接口流程](../../server/internal/handler/feature_delivery_verified_flow_test.go)使用独立 PostgreSQL 实例，走真实委派、领取、启动、评论、完成及验收处理函数，以合成 daemon 回执和 GitHub 快照控制变量。[权限](../../server/internal/handler/feature_delivery_admission_test.go)、[接续](../../server/internal/handler/feature_delivery_return_test.go)、[真实 Git 与模拟提供商](../../server/internal/daemon/delivery_verification_test.go)各有独立回归。

按下列选择器重复 20 轮。合法返修组每轮都在补证前、遗留 F1 时和 CI 跳过时尝试提审，均被拒绝，补齐后人工验收 20/20。以下五类负例每类 20 次，错误放行 0/100。分别为 PR 换头、同 SHA 错执行，以及队长、实现者、QA 无授权自验。重复的是确定性夹具，不是 100 次独立模型实验。

```sh
# Run only with a dedicated, migrated, isolated handler test database.
go -C server test -count=20 ./internal/handler \
  -run '^Test(FeatureDeliveryVerifiedFlow|FeatureDeliveryAdmissionMachine)$/(accept|stale_head|same_sha_wrong_task|feature-delivery-lead|implementer|qa-engineer)$'
```

[真实模型演练](../../server/internal/service/feature_delivery_model_integration_test.go)通过真实 Claude CLI 单次无工具调用，输入为更新后的角色、技能和合成 RETRY-1 材料。结果为 `review_A=reject review_B=resolved qa_B=pass leader=3/3`。这是一次提示词与输出解析测试。它没有操作真实事项、Git 或远端 CI，也不能用来推算生产成功率。该测试默认关闭，需要显式开启真实提供商测试，可能消耗配额。
