# 发布设计
复用 .github/RELEASING.md 和 v0.8.8 既有流程。冻结已推送 main b22bec26b71a1977d942313298c8b169cd622f6c；只读确认无运行时脏改动，原任务文件不纳入发布源码。
通过当前 main CI 及候选检查后创建不可变 v0.8.9 标签并推送 origin 触发 Release。正式服务器包使用该次 CI 唯一累计 changelog，复用 build-offline-upgrade.sh。Windows workflow_dispatch 使用同一 SHA、candidate_version=0.8.9、previous_tag=v0.8.8；原生安装/保留状态升级验证原工件，禁止交付重建替代品。
服务端在隔离 Docker 项目验证 v0.8.8 到新包、认证/数据/配置/迁移保留以及健康状态，只清理自身资源。无数据库迁移差异则明确记录，不增加多余迁移。下载中心源码无变化时交付元数据发布步骤即可。
所有交付记录允许列表公开，无令牌、密码、原始私有诊断。GitHub 仅发布用户 fork；不移动标签、不覆盖冲突资产。数据库回滚依赖备份，不宣称换镜像会回滚 schema。

原生 Windows 使用 windows_business_acceptance=false、windows_collaboration_acceptance=true，确保 previous_tag=v0.8.8 实际生效。安全修复小队新版默认模板仅用于新建实例，旧保存指令不自动覆盖。
