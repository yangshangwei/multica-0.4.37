# 四角色协作验收独立复核

复核日期：2026-12-01。复核角色：`acceptance_review`。产品基线：`20e0d8486`。

结论：**计划内四角色人工协作验收通过，保留 D01 这一项已确认的 P2 导航缺陷。** 四个独立端到端场景分别有本轮 PASS 证据；报告准确保留原失败和未覆盖边界，可以按本任务范围交付。此结论不表示产品零缺陷，也不表示某一次完整 Web 命令全部通过。

本复核检查测试源码、运行回执、截图、数据库/读取核验脚本及产物、最终报告和缺陷记录。审阅者独立运行了目标 ESLint 和两个目标 TypeScript 检查；业务场景由 Web、Electron 执行者运行，末次数据库审计及四账号重新登录由根会话执行。审阅者未重跑有状态业务测试、未新增账号、未删除数据、未改产品代码；仅写入本复核文档。测试源码修正由各自负责人完成。

## 验收标准与证据

所有下列运行产物均位于本机私有目录 `.context/collaboration-four-role-acceptance/`。

| 标准 | 核对结果 | 证据与边界 |
| --- | --- | --- |
| A01 四个真实账号 | 通过 | manifest 中四个唯一账号；产品/项目为来源空间成员，研发/测试为空间外参与者。四独立 Web 会话及原生密码表单登录，末次 `retained-read-02` 四次登录均 200 且 ID 精确匹配。凭据文件权限 0600。 |
| A02 四角色主线 | 通过 | `web-04` 的主线场景 PASS；产品→项目→研发、索取信息/返回、两轮研发/测试交接、V1退回和V2验收。末次读取核验有序十次交接的参与者/接收人及创建通知加十次交接通知，共十一条定向通知。 |
| A03 正式结果/历史 | 通过 | 主任务 V1/V2 的提交ID、研发作者、结果/依据、附件、产品决定及退回原因/目标分别核对；评论不替代正式提交。原生提交ID与精确验收ID直接相等。 |
| A04 权限边界 | 通过 | 原处理人代提交403、非发起人代验收403、待验收转交/通用改状态409；未加入/被移除的测试账号任务和文件404。来源成员讨论及读取权限独立核验，未误称来源项目成员也被排除。 |
| A05 并发/恢复/通知 | 通过 | `web-05` 恢复场景 PASS；仍有权限的发起人使用旧观察得到409，已失权限的原处理人403；同key创建/评论重放不重复。真实提交已落库后丢响应，刷新用原GET恢复，一次UI提交POST、一份交付；通知实际点击并定位精确评论，草稿刷新保留。 |
| A06 生命周期/零执行 | 通过 | `web-06-states` PASS；取消、重开、自完成，重开样例经真实 Start work 达到 in_progress。末次全库 commands/runs/dispatches 均0。 |
| A07 Web/原生 | 通过，有明确范围 | production Web；`desktop-02` 实际 macOS Electron，1 PASS、0 FAIL/SKIP/RETRY。原生密码登录、交接、关闭/重启后会话和草稿、上传、精确验收、production文件IPC下载字节/hash、真实退出后切账号隔离。属于 production renderer/preload 与选定 Main 路由/IPC 的受控 harness；不替代完整安装器或已安装 Main 验收。 |
| A08 保留数据 | 通过 | `data-audit-final-02`、`retained-read-02` exit0。保留29任务、11绑定附件；11个推荐样例可按权限读取，所选6份文件HTTP内容字节/hash核对。保留失败数据、profile、上传和下载，无删除teardown；registry owner=human、TTL=0。 |
| A09 可复查交付 | 通过 | `report.md`、`defects.md`、Web/原生/本独立复核记录，任务链接、账号私有位置、环境/基线、每次日志回执和截图齐全。数据库/上传备份存在且0600，检查过归档目录可读；未做恢复演练。 |

## 四个独立场景的通过归属

| 独立场景 | 本轮有效通过证据 |
| --- | --- |
| Web完整四角色主线 | `web-04` 第一场景 PASS，主任务 `01a22f68-f5fe-7c44-87a9-0951f059c81a` |
| Web七个状态/权限样例 | 最终 `web-06-states` 1 PASS；重开样例 `01a22f80-9651-7caa-807b-7b0fbda650ac` 已真实进入 in_progress |
| Web并发与提交响应恢复 | `web-05` 第二场景 PASS，恢复任务 `01a22f71-7cf6-738a-89d0-6f6e7e9e68d1` |
| Electron完整旅程 | `desktop-02` 1 PASS，完成任务 `01a22f67-299d-7799-b641-8daf16e2f12f` |

`web-04` 整体退出码为1：主线通过、状态断言失败、恢复未运行。`web-05` 两场景通过，随后状态场景因补充实际 Start work 再单独通过。重跑次数、状态数据行和业务步骤均不另计为独立场景。原生首次失败也保留，未将完成业务后的定位失败改写成通过。

## Findings (fixed)

以下审阅意见由文件负责人修正并进入最终源码；审阅者未跨越写入范围代改代码。

- 文件：`e2e/collaboration-four-role-acceptance.spec.ts`。补充真实通知点击到精确评论；强化V1/V2的结果、依据、作者、决定人、原因和目标断言；验证项目评论作者。将原处理人的权限403与仍获授权发起人的过期观察409分别验证；增加待验收通用改状态拒绝、同key创建重放。
- 文件：`e2e/collaboration-four-role-acceptance.spec.ts`。来源成员DTO缺省 `write_context` 按既有合同归一化为空；重开样例补真实 Start work 和 in_progress 断言，报告标题与实际状态一致。
- 文件：`e2e/collaboration-four-role-desktop.spec.ts`。拒绝文案限定命名 Issue detail 区域，继续验证404及标题不泄露；直接比较提交ID和验收ID。
- 文件：上述两份spec及 `e2e/fixtures/collaboration-four-role-acceptance.ts`。结束会话后再确认最终证据结果，关闭失败不能留下虚假PASS；根E2E的core模块改为既有源文件相对导入。目标lint将 `**/e2e/**` 明确归为允许消费已声明devDependency的测试路径，依赖规则仍为error，无新增依赖或禁用规则。

这些改动加强现有验收并复用既有API、UI助手和schema，没有新增业务抽象或修改产品行为。

## Findings (not fixed)

- **D01：同一文档仅改变 `#memory` 不打开共享上下文抽屉。** `deeplink-diagnostic-result.json` 对同一任务给出 sameDocument 的 memory/dialog 均不可见，而 reload/fresh 均可见；可见工具栏可以正常打开、编辑和保存。这是确认的导航缺陷，建议P2。产品路由修改超出本次测试源码范围，因此保留证据并在 `defects.md` 交付，未修复。`web-deeplink-03` exit0只代表诊断完成。
- 原生安装器/完整已安装Main、其他操作系统、真实订单导出业务实现、商业模型和生产部署均未验证；这是报告明确列出的范围边界，不计为已通过。
- 备份已生成且目录可读，未测试恢复；后续恢复演练需要独立环境。本轮未因备份而删除或替换在线保留数据。

未发现需要阻止本次测试交付的其他未解决问题。已保留一项产品缺陷，故不做“零错误/零缺陷”声明。

## Verification

- **Lint：通过。** 审阅者对三份新增E2E文件独立执行定向检查，记录为 `review-targeted-lint-final.log`。初次定向检查发现的新文件import/测试glob问题保留在 `review-targeted-lint.log`，不归为历史问题。Web负责人最后一次 `web-lint-final.json` exit0；标准 `lint-01.json` exit0，仍有既有UI 3条、Views 27条warning，不宣称无warning。
- **TypeCheck：通过。** 审阅者对Web及Desktop目标配置独立执行 `tsc --noEmit`，输出分别在 `review-web-types.log` 和 `review-desktop-types.log`；最终Web `web-typecheck-final.json` exit0；标准仓库 `typecheck-01.json` exit0。最终Web两文件hash与 `web-final-source-hashes.json` 精确一致。
- **Tests：四个独立E2E场景各有本轮PASS，归属见上表。** 无产品源码变更，未重复全仓TS/Go单测或 `make check`。构建、收集和API前置不作为UI业务通过证据。
- **保留核验：通过。** 检查根会话的只读DB审计和重新登录/HTTP核验实现及末次产物；`data-audit-final-02.json`、`retained-read-02.json` exit0，`retained-verification.json` status=passed，29任务/11附件/11推荐样例/零共享执行。较早读取因并发准备新样例而使用过期快照的失败保留。
- **报告一致性：通过。** 最终 `report.md`、`defects.md`、`research/web.md`、`research/desktop.md` 与上述证据一致；D01保留、四场景统计准确、来源权限和原生范围措辞准确。凭据和原始私有运行资料不纳入Git。

本复核只新增 `research/independent-review.md`；最终任务清单、提交及归档由根会话处理。
