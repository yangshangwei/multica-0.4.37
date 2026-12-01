# 本轮发现

## D01：已打开任务时仅变更 hash 不打开共享上下文

- 建议优先级：P2，导航边界问题；不阻塞人工交付、权限校验或资料保存。
- 环境：production Web `http://localhost:13800`，BUILD_ID `_u553aptMLHa6OoM7NLJA`，产品基线 `20e0d8486`。
- 账号：研发 `qa1201dev`。
- 任务：`01a22f68-f5fe-7c44-87a9-0951f059c81a`。
- 复现：先打开 `/account?view=participating&issue=<ID>`，关闭辅助抽屉；在同一文档将地址改为相同URL加`#memory`。
- 实际：URL已经带`#memory`，Shared context抽屉和memory区仍不可见。
- 预期：支持的memory锚点导航应展开对应抽屉。
- 对照：刷新带hash的URL、在新页面直接打开该URL，均展开；点击可见Shared context工具栏按钮也能正常编辑、保存、同步。
- 证据：私有目录`deeplink-diagnostic-result.json`，`web-deeplink-03.{json,log}`，退出码0表示诊断脚本完成，不表示问题已修复。原主线失败保留在`web-03`。
- 处置：本任务是测试验收，未扩大修改产品路由；记录为明确待修缺陷。可暂用工具栏或刷新链接进入。

## 测试接线修正（不计作产品缺陷）

1. 密码账号没有email，邮箱邀请返回400；改用正式的一次性成员分享链接加入。
2. 通知入口是链接而非按钮，修正定位后精确任务/评论跳转通过。
3. 来源成员原始DTO可省略write_context；按既有解析合同以null处理，未扩大权限。
4. 已转交的原处理人先触发403权限拒绝；另用仍获授权的产品账号证明过期观察409。
5. 原生拒绝提示同时存在于列表和详情；限定Issue detail区域，保留404和不泄露标题断言。
6. 重开并转交只产生todo；补实际Start work操作并验证in_progress，最终样例与标题一致。
7. 根ESLint默认测试glob不覆盖fixture，定向检查仅将e2e声明为devDependency使用区域，保留依赖规则error等级；无新依赖、无规则关闭。

所有首次失败、后续复验及其业务数据均保留。未把原失败命令改写为通过。
