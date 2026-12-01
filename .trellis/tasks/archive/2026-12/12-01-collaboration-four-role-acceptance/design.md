# 验收设计

## 环境与保留

使用本checkout的当前源码，专用本地password API、production Web、production Desktop renderer及真实Electron。独立registry目录避免启动时自动清理旧证据环境；新环境非ephemeral、TTL=0，私有env、账号密码及运行日志位于`.context/collaboration-four-role-acceptance/`。公开交付文件不得含密码、token、完整数据库连接串。

以正式API注册四个账号并完成onboarding；初始拟定用户名qa1201product/qa1201dev/qa1201project/qa1201test，冲突时使用独立后缀且留清单。账号创建后立即持久化凭据，重跑复用。产品和项目加入来源空间；研发和测试以跨空间参与关系获得任务权限。界面主线使用四个独立BrowserContext，英文稳定定位与中文合成业务内容；最终补充中文可读截图。

## 验证边界

复用现有`e2e/fixtures/`能力，新增此任务专用、显式opt-in的Web/原生验收脚本与fixture，默认套件不会创建保留数据。真实UI推进主线；API用于账号/环境前置、留存状态准备、读取核对及负向权限请求。没有DELETE teardown。精确记录创建的账号和任务ID，重跑不凭标题覆盖用户编辑。

主线及边界写入顺序执行；Web与Electron复用账号，但使用独立任务，避免责任竞争。API和Web运行身份、构建ID及git基线写入证据。故障注入只丢弃客户端已提交写入的响应，恢复沿用原key读取，不能用mock响应伪造业务成功。

## 实施落点

- 根会话负责任务文档、专用环境、最终复查及交付。
- Web子代理负责`e2e/collaboration-four-role-acceptance.spec.ts`和`e2e/fixtures/collaboration-four-role-acceptance.ts`，四账号、主线、八状态、权限/恢复断言及私有manifest。
- 原生子代理负责`e2e/collaboration-four-role-desktop.spec.ts`，在共享manifest可用后验证相同四账号与独立原生任务，不改Web代理文件。
- 检查代理复核源码范围、数据保留与证据，不复述既有任务通过结论。

产物保持任务专用，不新增通用业务抽象，不改旧测试以掩盖失败。失败修复限定位器/测试接线/环境；产品错误独立记录和定位后处理。
