# QuestCounter 第三方组件和署名

QuestCounter 的品牌标识与委托单插图为本项目原创。项目名称的灵感来自《怪物猎人》中的任务柜台。项目未使用该系列的标志、角色、美术资源或界面素材。

- 项目工作流和 H2 字段参考 [AI Project Board 的 Question406 fork](https://github.com/Question406/AIProjectDashboard/tree/bee17b3)，Daniel Huang，2026。[MIT 许可](licenses/LICENSE-AIProjectDashboard)。没有随程序分发旧 JAR、数据库或管理凭据。
- [Dice UI Kanban](https://www.diceui.com/r/kanban.json) 的注册表源码位于 `web/src/ui/kanban.tsx`，Sadman Sakib，2024。[MIT 许可](licenses/LICENSE-dice)。本项目适配了工具函数导入、纵向排序、键盘邻居定位与放弃列外拖放。
- [shadcn/ui](https://github.com/shadcn-ui/ui) New York v4 的 Button、Badge、Dialog、Dropdown Menu、Input、Label、Sheet 和 Textarea 在 `web/src/ui/`，shadcn，2023。[MIT 许可](licenses/LICENSE-shadcn)。本项目调整了导入、关闭按钮语言和主题。
- [生产依赖许可文本](licenses/DEPENDENCIES.txt) 包括 Go、modernc.org/sqlite、React、Zustand、Radix UI、dnd-kit 和 Lucide 等。二进制可用 `./board licenses` 查看。依赖升级后，先构建再运行 `python3 scripts/notices.py` 重新收集许可。
