# 四角色协作验收报告

结论：计划内四账号协作主线、状态样例、权限/恢复及真实Electron流程通过；额外发现1项P2导航问题D01，未修改产品代码。详见`defects.md`。本任务的测试和交付已完成，不宣称产品零缺陷。

## 访问与账号

Web：<http://localhost:13800/login>。工作空间：四角色协作验收。建议先用产品账号打开下面的主线和状态样例。

| 岗位 | 用户名 | 来源工作空间关系 |
| --- | --- | --- |
| 产品 | `qa1201product` | 来源成员 |
| 研发 | `qa1201dev` | 空间外协作参与者 |
| 项目 | `qa1201project` | 来源成员 |
| 测试 | `qa1201test` | 空间外协作参与者 |

登录说明及密码保存在本机gitignored私有文件`.context/collaboration-four-role-acceptance/login-info.private.md`，原始凭据为同目录`accounts.private.json`（均0600）；本报告不复制凭据。所有账号均经末次重新登录验证。

## 推荐查看的保留样例

以下11个链接来自成功运行及最终读取复核。总共保留29个任务、11份已绑定附件，包括失败前现场及之前复测样例；不把29行数据当作29个通过用例。

| 样例 | 最终状态 | 当前处理人 | 直达 |
| --- | --- | --- | --- |
| 四岗位完整交付（V1退回、V2验收） | `done` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f68-f5fe-7c44-87a9-0951f059c81a) |
| 等待产品补充信息 | `blocked` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-78cc-79f2-9a93-d87017ca4e9f) |
| 待产品验收 | `in_review` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-833a-7441-8997-7298c89aeb83) |
| 退回研发修改 | `in_progress` | 研发 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-87a2-70fa-b4e7-84d706fcb31b) |
| 已取消 | `cancelled` | 项目 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-8ff5-751c-a075-3eeff4800d42) |
| 重开后研发处理中 | `in_progress` | 研发 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-9651-7caa-807b-7b0fbda650ac) |
| 产品自行完成 | `done` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-a742-748f-8e5b-79574142b360) |
| 测试参与者已移除 | `todo` | 研发 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f80-aed8-700f-9e08-a39ffe0516c6) |
| 提交响应丢失后恢复 | `done` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f71-7cf6-738a-89d0-6f6e7e9e68d1) |
| Electron交接与验收 | `done` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f67-299d-7799-b641-8daf16e2f12f) |
| Electron测试账号无权访问 | `todo` | 产品 | [打开任务](http://localhost:13800/account?view=participating&issue=01a22f67-7943-7ecd-a888-4fafd984b3ca) |

移除参与者样例和原生隔离样例对测试账号拒绝访问；产品/项目的来源成员权限独立存在，不将“测试无权”描述为“只有产品可见”。

## 实际证据

| 验收标准 | 本轮证据及结果 |
| --- | --- |
| A01 四账号 | 四个唯一账号；四Web独立会话和四个原生密码表单登录；`retained-read-02`再次登录核对ID通过 |
| A02/A03 主线与交付 | `web-04`主线PASS；主任务10次有序交接，创建通知+10次目标接收人通知核对通过。V1研发提交/产品退回；V2研发提交/产品验收，结果依据及4份文件保留 |
| A04 权限 | 原处理人代提交403；三个非发起人代验收403；待验收转交/通用改状态409；未加入/移除测试读取任务与附件404；来源成员讨论权限保持 |
| A05 并发与恢复 | `web-05`恢复场景PASS；仍获授权的旧观察409，原处理人403；创建和评论同key重放不重复；已提交但响应丢失后原GET恢复，交付仅1份；通知UI跳转精确评论、草稿刷新保留 |
| A06 生命周期/无共享AI | `web-06-states` PASS；七状态样例含真实Start work后的in_progress；全库commands/runs/dispatches均0 |
| A07 Electron | `desktop-02` 1 PASS/0 FAIL/0 SKIP/0 RETRY：真实进程重启/草稿、交接、精确验收、native IPC下载字节、退出切账号/旧深链拒绝 |
| A08 保留 | `data-audit-final-02`及`retained-read-02`通过：29任务、11附件、11推荐样例、6份推荐样例附件HTTP下载hash/字节相等；无删除teardown，TTL0 |
| A09 报告 | 本报告、defects、research三方记录、逐运行日志/回执、截图、私有账号清单、数据库与上传备份均存在 |

本轮有4个不同的端到端场景：Web主线、Web状态、Web并发恢复、Electron旅程。它们分别具有最终PASS，不累加复跑或步骤数制造测试数量；没有宣称一次运行全部Web场景全绿。`web-04`总体命令仍为失败（主线通过、状态场景失败、恢复未运行）。

## 检查与原始失败

- 标准`pnpm lint`六任务通过，保留既有UI 3条及Views 27条warning；`pnpm typecheck`九任务通过。
- 新增三个E2E文件的目标TypeScript和定向ESLint通过。fixture的目标lint只将`**/e2e/**`列为devDependency消费区域，依赖规则保持error，没有新增依赖或关闭规则。
- production Web构建启动、Desktop构建通过。测试专用改动未改变产品源码，未重复全仓TS/Go单测或make check；本轮业务证明来自真实API/Web/Electron。
- 首次环境启动缺psql PATH，使用现有libpq修复。初次邮箱邀请、通知定位、source-only DTO缺省和原生重复文案定位失败均保留，见defects说明。
- `retained-read-01`因Web仍在写入新状态样例而读取了较早DB快照，附件比对缺记录；停止写入后重新取审计快照，`retained-read-02`全部通过，不将早期失败改写。
- D01诊断首轮误等待已被modal隐藏的背景标题，修正诊断等待后完成fresh/reload对照。`web-deeplink-03`是诊断完成，不是D01修复通过。

## 环境与数据保留

产品基线`20e0d8486`；Web BUILD_ID `_u553aptMLHa6OoM7NLJA`；API18880/Web13800/renderer5974，数据库`multica_four_role_20261201`。具体PID和构件hash见私有`runtime-provenance.json`。账号/环境、原生profiles、上传与下载文件均不提交Git。

独立registry中owner=human、ttl_hours=0、expires_at为空。API与Web保持运行。静态Desktop renderer由独立有记录的进程提供，registry未启动完整Desktop组件，因此其desktop状态不能代替原生证据。后续测试文档提交不改变本轮产品构件基线。

环境管理：`bash .context/collaboration-four-role-acceptance/manage.sh status|start|stop`。stop只停API/Web，保留数据；请勿执行destroy或db-drop。

备份：`.context/collaboration-four-role-acceptance/backup/database.dump`与`uploads.tar.gz`，私有0600，摘要见`backup.json`。备份已创建并检查目录可读，未执行恢复演练。

## 边界与剩余风险

D01同文档hash导航问题待修，工具栏/刷新可用。业务材料为合成样例，不证明真实订单导出实现正确。Electron证据覆盖macOS真实进程、production renderer/preload和选定Main路由/文件IPC的受控harness；不覆盖完整安装器/已安装Main、Windows/Linux、生产部署或商业模型。保留账号只用于本地验收。

## 改动与简化

新增Web验收spec、共享四角色fixture、Electron验收spec；复用原有协作UI助手和正式API。记录任务/缺陷/报告和E2E保留规范。无产品代码修改、无新依赖、无业务功能替代或重构。
