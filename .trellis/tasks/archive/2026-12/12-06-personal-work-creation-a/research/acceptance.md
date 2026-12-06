# 方案 A 验收记录（2026-12-06）

## 当前结论

方案 A 的 AC-01～AC-12 已按既定证据范围完成。共享组件、API 边界、真实后端、生产 Web 与原生 Electron 验收全部通过。

## 范围与改动

- 复用 PropertyPicker / WorkspaceAvatar 实现工作空间名称、标识、拼音搜索，按 UUID 选择并保留分空间草稿。
- 复用 QuickCreateActorPicker / StatusPicker，将智能体与初始状态前置，保留完整状态目录与自定义名称。
- 仅本创建流程启用严格预览；异常、旧响应和未确认状态不能启用创建。
- 状态、智能体和小队查询传递显式目标空间及取消信号，清除旧 slug 头。
- 发现并修复共享最大化弹窗在生产 CSS 优化后仍带半宽/半高位移的问题：仅在最大化时将两个 Tailwind 位移变量归零。
- 新增旧智能体预览晚到、工作空间 403 后恢复草稿回归；E2E 补充真实请求头/预览断言和测试 gate 恢复。
- 不新增依赖、后端接口、迁移或移动端改动；保留工作区内无关 triage 变更。

## 已完成检查

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Core API / 状态边界 | 70 tests passed | research/core-check.md |
| 工作空间查询 / 创建恢复 / 草稿 | 24 tests passed | output/personal-work-creation-a-20261206/core-recovery-resume.log |
| Views 选择器 / 表单 | 68 tests passed | research/form-completion.md |
| 既有弹窗行为 | 7 tests passed | research/core-check.md |
| 生产编译 CSS 几何回归 | 1 test passed；修复前可复现 | scripts/popup-maximize-css.test.mjs |
| 全仓类型检查 | 9 tasks successful | output/personal-work-creation-a-20261206/typecheck-resume.log |
| 全仓 lint | 6 tasks successful，0 errors；既有 warnings 保留 | output/personal-work-creation-a-20261206/lint-root.log |
| 独立源码审查 | 无 P0/P1/P2 | research/final-review.md |
| 实际编译共享 UI | 四组全部通过；无 page error | output/personal-work-creation-a-20261206/browser-report.json |

界面组合：1280×900 中文浅色、390×844 中文深色、375×667 英文浅色、1280×900 英文深色。宽窄最大化、下拉边界、44px 入口、长名称、同名空间、搜索/焦点、A→B→A 草稿及预览/底部按钮可达均实测。视觉判断见 research/visual-verdict.json。

## 验收映射

AC-01～03、10：真实选择器组件及编译浏览器交互；AC-04、06、09：目录 API / 表单恢复测试；AC-05、07、08：严格 API、延迟状态/智能体响应、重试测试；AC-11：编译 CSS 与上述视觉矩阵；AC-12：恢复单测及真实 Web/Electron 四场景均通过。

## 真实后端与桌面验收

- 生产 Next.js / Electron 构建均通过。
- `collaboration-personal-work.spec.ts` 与 `collaboration-personal-work-compat.spec.ts`：Web / Electron 各两场景，**4 passed，0 failed，0 skipped，0 flaky**，93.1 秒。
- 待办真实预览为 1、待规划为 0，工作空间 UUID 请求头正确、旧 slug 为空；响应丢失恢复只发送一次创建请求、只入队一次；待规划创建入队数为 0。
- 真实后端专项 **4 tests passed**，独立 Go 测试数据库已删除。
- 原生验收使用实际 Electron 进程、生产 renderer/preload 及隔离 profile；未运行安装器/升级器，也未调用已安装的真实智能体或模型服务。
- 证据：`output/personal-work-creation-a-20261206/real-e2e/final-run-1/playwright.json`、同目录 artifacts（包括 Web/Electron 创建预览截图）；详见 `research/real-acceptance.md`。

## 交付边界与风险

- 源码独立审查无 P0/P1/P2；全仓 lint 有既存 warnings，未扩展到无关文件。
- 执行规则未改。预览描述按当前规则是否触发，实际开始时间仍取决于环境和排队；真实模型执行不属于本次验收。
- 本次无新依赖、接口、迁移；保留已有草稿协议和共享控件默认行为。
- 文件范围见 `research/changed-files.md`；源文件指纹见 `research/source-manifest.json`。
- 本任务测试 API / Web / Electron renderer 与编译预览服务已停止；执行 gate 恢复原值，验收数据库保留，独立 Go 测试库已删除。
- 用户已确认提交并归档；功能提交 `f2b9069661`、弹窗修复 `d76bfadd69` 均直接落在 main。未推送远端。
