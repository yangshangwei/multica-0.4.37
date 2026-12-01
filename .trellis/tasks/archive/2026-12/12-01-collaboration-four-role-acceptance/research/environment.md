# 专用保留环境

- 基线：`20e0d8486`，分支`test/collaboration-four-role-acceptance`；产品源码未修改。
- Web：`http://localhost:13800`，production BUILD_ID `_u553aptMLHa6OoM7NLJA`。
- API：`http://localhost:18880`，密码登录、允许注册；专用数据库`multica_four_role_20261201`。
- Desktop：`http://localhost:5974`，本checkout构建的renderer/preload与真实Electron；完整安装器/Main不在证据范围。
- 私有目录：`.context/collaboration-four-role-acceptance/`，账号和env权限0600，gitignored。
- 独立registry `registry/envs/four-role-acceptance/`：owner human、TTL 0、expires空，无自动销毁。附件保留在私有目录uploads。
- 环境管理：`bash .context/collaboration-four-role-acceptance/manage.sh status|start|stop`；stop保留数据库和附件。保留用户复查用服务。
- `runtime-provenance.json`保留监听PID、commit、源码hash和构件hash；每条run命令有独立log/json。
- 首次启动仅因psql未在PATH失败；已使用机器现有libpq路径，无依赖安装、无数据删除。
- 标准lint六任务、typecheck九任务通过；Views现有warning仍保留。Desktop build通过。

这里不把账号初始化或API种子创建视为业务通过。四角色主线与原生实际结论由对应运行证据决定。
