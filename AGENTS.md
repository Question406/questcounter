# QuestCounter 日常操作

本目录是 QuestCounter 的源码。任务、认领、验证和知识记录使用现有接口。真实工作记录由运行实例管理，数据库、令牌、日志、导出和备份都放在仓库外。开发测试只使用合成数据和独立数据目录。访问已有服务器请先核对 `TRACKER_URL`，避免额外启动另一套调度器。

## 读取和核对

- 用 `./board status` 和 `./board overview` 读项目目标、最新已发布进展、完成数和受阻数。本地没有实例并且确实需要本地服务时用 `./board start`。默认端口为 18728。数据目录内的 `port` 文件或环境变量可覆盖本机端口。升级时自动识别旧数据目录。
- 名称和说明可以在网页修改。先用 `./board get /api/projects` 取最新项目 ID，再读取 `/api/projects/<id>/board`、`/dependencies`、`/knowledge`、`/reminders`。同名或近似项目先核对上下文。
- 取任务当前版本、前置、阻塞、验收证据和变更记录用 `/api/projects/<id>/tasks/<taskId>`。只需历史时加 `/history`。知识条目用 `/api/projects/<id>/knowledge/<knowledgeId>`，草稿列表用 `?status=DRAFT`。
- `./board tools` 列出写入操作，`./board tools <name>` 查参数。使用 `./board call <name> '<JSON>'`，多行内容可从标准输入传入。认领凭据由客户端保存，不打印或转发令牌。

## 项目、里程碑和证据

- 用 `create_project` 写交付物、完成标准和参考链接。创建任务前先查现有列表。里程碑用 M1、M2 等编号，说明写负责人、截止日、验收条件和需要的决定。未知值写“待定”，日期字段未知时留空。
- 用 `create_tasks` 按真实依赖建卡。批内 `dependsOnIndexes` 从 1 开始，已有任务用 `dependsOnTaskIds`。按类别、前置是否完成和 `sortOrder` 判断 `claim_next_task` 的候选，拖拽顺序与认领优先级独立。指定任务可用 `claim_task`。
- 实验开始前记问题、假设、对照、指标和判定标准。实验后追加实际观察、产物、对主张的影响和下一步。用 `report_implementation` 留阶段证据，满足约定条件后用 `complete_task` 记录核验结果和链接。验收与假设是否得到支持分别判断。用 `block_task` 留卡点、等待对象和解除条件。
- 写入时带上最新 `expectedVersion` 或 `version`。写入后读回核对。超时、断线或版本冲突先查现状，避免重复建卡或覆盖用户编辑。只有在明确交接或凭据丢失且核对过任务后，才用 `reset_task_claim` 并写原因。

## 进展和决定

- 以 `项目进展 · YYYY-MM-DD` 为标题，通过 `submit_knowledge_draft` 提交 CONVENTION，内容写阶段、推进状态、硬截止、当前里程碑、最新证据、待做决定、下一步、负责人、等待事项和下次检查日期。
- 重要决定通过 DECISION 记录日期、选择、理由、证据和来源任务。目标变化同步写入最新进展。待用户决定的内容留草稿。已经核实的记录用 `review_knowledge`，带 `knowledgeId`、`expectedRevision` 和 ACTIVE 发布。
- 周回顾先看硬截止及阻塞他人的交付，再找最能改变判断的验证。列出新增证据、下一周重点、待跟进对象和检查时间。比例来自看板，研究结论由证据支持。
