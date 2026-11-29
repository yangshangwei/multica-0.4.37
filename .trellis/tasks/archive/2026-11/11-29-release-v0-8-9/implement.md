# 执行计划
- [x] 核查 v0.8.8..冻结源码，配置/脚本/SQL/下载中心差异，复核计划。
- [x] 确认冻结提交 main CI 46270690528 成功；原生 Windows 46271476253 成功，原始候选安装/覆盖升级/重装及下载中心验证完成；发布脚本检查完成。
- [x] v0.8.9 已推送至冻结提交；Release 46276449159 全部必需步骤成功（77 Go 包、实际漏洞扫描、四架构构建、镜像清单、正式发布）。唯一 changelog 已取得，14 条历史发布保留，远端三份摘要匹配。
- [x] 构建 linux/amd64 离线包并执行隔离旧版升级/数据保留/健康验证；password/device 两种模式、备份恢复、重启、故障闸门及资源清理通过，正式包 SHA256 为 b96ab594bb907364a4dc3ccbb02092226d9f728de03b27aede2ef54824e004df。
- [x] 收集 Windows 已验收原包与更新元数据，检查摘要/版本/架构；原生验收及独立复核见 research/desktop-delivery.md 与 research/prepublication-review.md。
- [x] 写中文升级说明、版本说明及实际构建/验收报告；单包校验和已生成。
- [x] 39 份公开载荷完整下载回验后生成 FINAL-VERIFICATION.json 和最终 SHA256SUMS.txt；后续两份回执也已下载，全部 41 份文件实际字节匹配，下载所得总清单 40 项全部通过。
- [x] 独立审查 39 份实际产物及原始验收凭据；36 份新增资产已上传正式 Release，3 份既有 changelog 保持原样，39 份远端尺寸及摘要与本地一致。
- [x] 两份最终回执已最后上传；GitHub 与本地最终 41 份资产的名称集合、大小及 SHA256 完全一致，未覆盖冲突资产。
- [x] 最终在线独立复核 PASS，无阻塞项；41 份实际下载、远端标签及资产状态复核见 research/final-publication-review.md。
- [x] 任务于 2026-11-30 归档，当前会话任务指针已清除；会话记录见 .trellis/workspace/artisan/journal-4.md 的 Session 205。

验收依据：当前 SHA CI、Release verify/vulnerability gate；原生 Windows lifecycle；真实 Docker 升级；归档结构和 embedded changelog/版本/架构；源文件差异审核；本地与 GitHub 资产 SHA256。

续接边界：复用现有标签、原生构件、隔离 v0.8.8 数据库与验收脚本，不重复发布或重建 Windows 构件。服务端唯一构建例外为已有记录的 Dockerfile.web build RUN 4 GiB 堆限制；必须验证最终运行镜像未加入 NODE_OPTIONS。Windows 业务状态保留、自动更新、签名信任及客户现场仍属于未验证范围。
