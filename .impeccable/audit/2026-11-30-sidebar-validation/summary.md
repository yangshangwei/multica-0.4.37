# 左侧菜单优化与复核

日期：2026-11-30。依据：[原始 Impeccable 审计](../2026-11-30-sidebar.md)。
用户授权：按审计建议优化，不新建任务。保留现有导航结构、语义色和 Web/Desktop 共享实现；未增加依赖。实施验收后，用户另行授权提交和推送。

## 七项建议的落实

| 审计发现 | 最终实现 |
|---|---|
| 取消固定依赖悬停，嵌套交互不可键盘访问 | 独立原生操作菜单，与链接、拖拽手柄并列；支持上移、下移、取消固定，移除后恢复到相邻入口 |
| 排序和宽度调整缺少替代操作 | 固定项支持键盘传感器和菜单排序；宽度支持可聚焦 separator、方向键、Home/End，以及帮助菜单中的 200/256/300/360px 预设 |
| 取消拖拽后列表与缓存脱节 | 删除持久化的本地 pins 镜像，只保留手势快照；取消和放下后采用最新 Query 数据，排序按最新 ID 顺序计算 |
| 详情读取失败让入口消失 | 临时失败保留缓存入口；冷失败显示重试；401/403/404 清理精确被拒绝的数据，保留旧服务端 view404 不自动取消固定的约束 |
| 窄屏缺少明确关闭入口及本地化 | 抽屉增加本地化标题、描述和 44px 关闭按钮；关闭/Escape 返回打开按钮，移除空白切换行 |
| 弹出菜单触摸尺寸不一致 | 工作空间、帮助、账户、固定项菜单及相关触发器统一窄屏/粗指针规则，保持其他菜单原有密度 |
| 切换按钮没有展开状态 | Provider 提供稳定 ID，触发器暴露桌面或窄屏的 `aria-expanded`，显示时绑定有效受控区域 |

复核额外修复：

- 图标栏通过帮助菜单选择宽度展开时，保留同一个 Help 按钮和焦点，避免 key/Tooltip 分支重挂载。
- 成功重试仅在重试按钮仍拥有焦点时，将焦点转交给恢复后的链接。
- Chromium 复现了窗口 blur 后真实 PointerSensor 未结束的问题。活动指针拖拽将 blur 转为所属 document 的 pointercancel，由 dnd-kit 执行实际取消与监听器清理；迟到的 pointerup 不提交排序。

## 修改范围

- `packages/views/layout/app-sidebar.tsx`：整合固定项、详情恢复及触摸规则，删除旧的嵌套操作、点击抑制标记和长期本地列表副本。
- `packages/views/layout/sidebar-pins.tsx`：固定项排序、独立操作和焦点恢复。
- `packages/ui/components/ui/sidebar.tsx`：抽屉语义、键盘宽度调整、宽度预设和展开状态。
- `packages/views/layout/help-launcher.tsx`、`sidebar-navigation-group.tsx`：帮助菜单整合、稳定焦点及触摸适配。
- `packages/views/locales/{en,zh-Hans}/{layout,ui}.json`、`packages/ui/types/i18next.ts`：中英文文案及类型。
- 六个新增/更新的行为测试文件，加上原有 Help、导航分组、宽度、自动折叠和语言键一致性回归。
- `.trellis/spec/core/frontend/global-scope-navigation.md`：记录输入、取消、缓存保护与焦点契约。没有新建 Trellis 任务。

## 验证证据

- 最终 Vitest：**11 个文件，207 项测试通过**（7.95s）。覆盖实际 Base UI 菜单、dnd-kit 指针/键盘传感器及真实 QueryClient 的错误恢复，不只依赖 AppSidebar 的 mock。
- 修改的 UI/Views TS/TSX 文件 ESLint 通过。
- UI、Views、Web 及 Desktop renderer TypeScript 检查通过。
- UI wildcard exports 检查通过，覆盖 63 个文件；`git diff --check` 通过。
- Impeccable detector 对目标实现返回 `[]`；它不能替代交互验证。
- [浏览器矩阵](round-1/results.json)：实际共享组件和编译 CSS，**10 个界面状态**，没有横向溢出或控制台/页面错误。截图包含中英文、浅深主题、200px 长标签、图标栏、390/320px 窄屏及 1100px 粗指针布局。
- 浏览器验证了宽度边界与持久化、独立菜单排序、键盘拖拽取消与后续缓存更新、缓存失败/冷重试/权限失败、抽屉关闭及焦点恢复。移动和粗指针布局的工作空间、帮助、账户菜单项均实测 **44px**。
- Chromium CDP 合成触摸验证了拖拽取消、再次排序，以及普通链接滑动仍能滚动列表。
- [失焦拖拽定向复核](round-1/blur-confirmation.json)：真实鼠标拖拽配合合成 window blur，验证传感器取消、缓存立即同步、迟到 pointerup 无写入、下一次拖拽/Escape 正常。
- [清理记录](cleanup.json)：自建 Vite 服务已停止，仅移除该 fixture 生成的缓存。

## 验证边界

浏览器 fixture 使用内存模拟 API 和简化导航适配器，未访问真实账户或写入后端。触摸和 window blur 为 Chromium 合成输入，未验证物理触屏、Safari、操作系统级焦点切换、屏幕阅读器或打包后的 Electron Main。没有进行性能剖析、完整生产构建或后端 E2E；此次改动没有涉及后端。
