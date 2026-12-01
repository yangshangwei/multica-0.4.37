# 四角色 Electron 验收

状态：2026-12-01 本轮通过。使用与Web相同的四个密码账号，没有创建第五个账号。全部任务、上传文件、下载文件、原生profile和首次失败证据保留。

## 实际结果

`desktop-02`：1 PASS / 0 FAIL / 0 SKIP / 0 RETRY，24.3秒。命令经根会话的任务数据库身份校验wrapper执行，API `http://localhost:18880`，production Web `http://localhost:13800`，production renderer `http://localhost:5974`，数据库 `multica_four_role_20261201`。

实际流程：

1. API前置创建独立原生任务，产品为发起人、项目为处理人。
2. 项目、研发、测试、产品分别通过真实Electron密码表单登录，核对返回user ID和账号tab所属身份。
3. 项目通过UI转研发；研发评论并转测试；测试评论并转回研发。评论没有生成正式交付。
4. 研发编辑未发送草稿，关闭Electron进程；相同私有profile重新启动，无token注入或重新登录，恢复原任务与草稿，再发送该草稿。
5. 研发通过UI提交结果、依据和真实上传的文本附件；产品通过UI验收。提交ID、界面待验收ID、验收ID和最终服务端决定精确相等。
6. 产品点击下载，production Main的文件IPC触发真实`will-download`；下载完成状态、文件名、字节和SHA256核对一致。
7. 新建产品私有任务并编辑草稿；通过真实UI退出产品账号，再登录测试账号。旧tab身份/历史、来源空间和草稿清除；旧任务API返回404，原生深链也显示拒绝且不暴露标题。
8. 测试仍能重新打开自己合法参与的已完成任务。四个存活原生会话均无page error、无工作空间header泄漏、daemon starts为0；新任务commands/runs/dispatches均为0。关闭会话失败数0。

## 留存任务

| 运行 | 任务 | ID | 最终观察 |
| --- | --- | --- | --- |
| desktop-02 | Desktop交接与验收 | `01a22f67-299d-7799-b641-8daf16e2f12f` | done，研发提交、产品验收，文件可下载 |
| desktop-02 | Desktop账号隔离私有样例 | `01a22f67-7943-7ecd-a888-4fafd984b3ca` | 产品处理，测试无权 |
| desktop-01 | Desktop交接与验收 | `01a22f5a-23b9-77c8-b1f5-ffc8aecdff86` | done，首次失败前已完成交付与下载 |
| desktop-01 | Desktop账号隔离私有样例 | `01a22f5a-6275-7b00-8cbc-4f22f78bffc4` | 已创建，API拒绝测试访问；随后测试断言定位失败 |

以上均可从Web `/account?view=participating&issue=<ID>` 进入，受当前账号权限控制。原生证据使用独立manifest，不与Web主manifest并发写入；根会话在最终交付时汇总链接。

## 证据

- 成功：`.context/collaboration-four-role-acceptance/desktop/1796091619686-a1ce9246/desktop-evidence.json`
- 初次失败：`.context/collaboration-four-role-acceptance/desktop/1796090766226-0e0cde49/desktop-evidence.json`
- 命令回执和输出：`.context/collaboration-four-role-acceptance/desktop-01.{json,log}`、`desktop-02.{json,log}`。
- 原生截图：`.context/collaboration-four-role-acceptance/desktop-playwright-02/collaboration-four-role-de-7f6d7-nd-isolate-account-switches-chromium/` 下的 `desktop-accepted.png`、`desktop-development.png`、`desktop-switched-tester.png`。
- 每次运行的私有profiles及下载文件位于上述 `desktop/<runId>/`；不会删除。证据保存renderer/preload/原生harness文件hash。

人工查看成功截图：任务标题、完成状态、处理人、结果和依据可读，切换测试账号后没有产品工作空间入口，窗口内无横向溢出。截图仅为界面证据，不代表参考图像像素比对，也不替代服务端验收断言。

## 首次失败与修复

`desktop-01` 实际执行到最后账号隔离断言，业务已返回404，但同一句拒绝文案在任务列表与详情各出现一次，未限定区域的定位器触发strict mode violation。修复限定命名的`Issue detail`区域；保留原API404、标题不可见和草稿清除断言，并补充提交/验收ID直接相等检查。没有修改产品代码、降低断言、增加重试或清理失败样例。`desktop-02`完整重跑通过。

## 检查及边界

- 新增 `e2e/collaboration-four-role-desktop.spec.ts`。
- `pnpm exec eslint --config packages/eslint-config/base.js e2e/collaboration-four-role-desktop.spec.ts`：exit0。
- `pnpm exec tsc -p .context/collaboration-four-role-acceptance/tsconfig.desktop-e2e.json`：exit0。配置继承仓库base并检查原生spec及其import依赖。
- Playwright收集成功，实际通过以desktop-02为准。
- 首次lint发现根E2E直接alias import未声明依赖，改为相对导入既有schema；没有新增依赖或lint禁用规则。
- 这是实际macOS Electron + production renderer/preload +选定production Main路由/文件IPC的受控harness。没有验证完整已安装Main、安装器/升级器、Windows/Linux原生、商业模型或daemon执行。
- 默认未显式开启 `E2E_FOUR_ROLE_ACCEPTANCE=1` 时该保留数据用例跳过，避免普通套件新增持久账号/任务。执行环境、账号密码均不写入提交。
