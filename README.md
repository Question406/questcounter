<img src="docs/questcounter.png" width="54" height="54" alt="" />

# QuestCounter

QuestCounter — A quest-driven project tracking framework for humans and AI agents.

QuestCounter 让开发者与 AI 智能体共用一套任务记录。你可以在浏览器里为论文或工程规划里程碑，让 Codex 认领已经具备前置条件的任务，再回到任务详情中核对证据和验收结果。

用一个 Go 进程维护论文、实验和工程项目。程序内嵌 React 页面、JSON API、SSE 和提醒调度器。项目、依赖、知识、证据、提醒规则及投递记录共用一个 SQLite 数据库。每台客户端访问常在线的同一个实例。关闭网页不会停止后端调度。

[Codex 操作说明](AGENTS.md) · [验收记录与资源测量](VALIDATION.md) · [第三方署名](NOTICE.md)

![QuestCounter 任务看板，示例数据展示人工与 Codex 协作、前置依赖和等待原因](docs/questboard.png)

## 命名与界面

名字的灵感来自《怪物猎人》里的任务柜台。Quest 代表一次有目标、过程和交付成果的委托。Counter 取“受理柜台”之意，涵盖任务的登记、认领、协作和交付。点击侧栏的 QuestCounter 标识可以读到这段来历。

- `QuestBoard` 是任务看板组件，`QuestDetail` 负责详情侧栏，`QuestLog` 展示历史。开发者可以独立维护这些组件。
- 界面继续使用“任务”“负责人”“前置任务”等常用术语。代码中的 `Task`、任务 ID、数据库表、HTTP API 和 `./board` 命令保持兼容。
- 标识是一块苔绿色的委托板，浅金色双角下钉着两张纸。看板用紫色折角标出进行中的任务，侧栏下方是飞龙与营地插画。项目与游戏发行方无隶属关系。

## 启动与数据目录

已取得对应平台的 `board` 可执行文件时，将它放在任意工作目录。以下命令以 macOS 或 Linux 的本地终端为例。

```sh
chmod +x ./board
./board start
./board status
./board overview
```

打开 [本地项目总览](http://127.0.0.1:18728/)。首次启动创建空库。使用 `./board stop` 停止当前数据目录对应的本机服务。前台运行用 `./board serve` 或直接执行 `./board`，支持 SIGTERM、Ctrl+C。长期运行建议用 launchd 或 systemd 监督前台命令，设置绝对路径、运行用户、持久目录和重启策略。

| 配置 | 默认值与用途 |
| --- | --- |
| `TRACKER_DATA` 或 `-data` | 新安装默认 `~/.questcounter`。需要本机可写磁盘和文件锁，目录应仅本人可读写。 |
| `TRACKER_ADDR` 或 `-addr` | 默认 `127.0.0.1:18728`，地址和端口一起配置。命令行 flags 放在子命令后、文件参数前。 |
| `TRACKER_URL` | CLI 的 HTTP(S) 服务根地址，默认由 `TRACKER_ADDR` 推导。只对客户端请求生效。 |
| `TRACKER_TOKEN` | 私人访问令牌。在非回环地址监听时必填，配置后至少 24 个字符。服务和 CLI 从各自环境读取。 |
| `TRACKER_WEBHOOK_HOSTS` | 允许的 HTTPS 目标主机，英文逗号分隔、无空格，显式端口也须匹配。默认不开放外部投递。 |
| `-paused` | 暂停整个调度器，适合恢复核验。网页和 CLI 仍可写入。 |
| `-local-hooks` | 测试时允许向回环 IP 的 HTTP 接收端发送，用完重启移除此参数。 |

### 已有实例升级

如默认新目录内没有数据库，程序会继续使用已有的 `~/.projtracker/tracker.sqlite`。已有实例无需改名、复制或重新导入数据。自定义目录仍由 `TRACKER_DATA` 或 `-data` 选择。升级前先做一致性备份，停止原 Go 实例后替换程序，使用原来的地址重启。

如果默认端口已占用，可在数据目录内建立名为 `port` 的纯文本文件，写入一个端口号，例如 `18729`。本机服务和 CLI 将共同使用 `127.0.0.1:18729`，网页入口为 [本地看板](http://127.0.0.1:18729/)。显式 `-addr`、`TRACKER_ADDR` 优先于该文件，客户端的 `TRACKER_URL` 仍可单独指定远端。

服务持久文件是 `tracker.sqlite` 及运行时可能产生的 WAL、SHM 文件。目录还会包含本地控制套接字、锁、PID、后台日志和 CLI 认领凭据。建议用 `umask 077` 和仅属主可访问的目录。不要将数据库放在多机同步盘，不要将数据目录、Webhook URL、令牌、备份或导出放进 Git。数据库中包含实际 Webhook 地址，备份须同样保护。

## macOS 与 Linux 构建

源码构建需 Go 1.26.12 或以上兼容版本、Node.js 和 npm。验证环境使用 Node 26.15.1、npm 11.21.3。运行时无需 Go、Java、Node.js、动态 SQLite 或额外网页目录。时区数据已嵌入。外部 HTTPS 访问需要操作系统的 CA 根证书和可用 DNS。macOS 使用 Mach-O 程序，Linux 使用无 CGO 的静态 ELF。按设备选择 arm64 或 amd64，并确保数据目录支持 Unix 域套接字、文件锁和 SQLite WAL。

```sh
make build
# 等价的分步构建
(cd web && npm ci && npm run build)
CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-s -w" -o board .
```

Go embed 读取 `web/dist`。全新 checkout 先构建前端再运行 Go 相关命令。依赖版本由 `go.mod`、`go.sum`、`web/package.json` 和 `web/package-lock.json` 锁定。交叉构建可复用同一次前端产物。

```sh
mkdir -p bin
for target in darwin-arm64 darwin-amd64 linux-arm64 linux-amd64
do
  GOOS="${target%-*}" GOARCH="${target#*-}" CGO_ENABLED=0 \
    go build -buildvcs=false -trimpath -ldflags="-s -w" -o "bin/board-$target" .
done
```

## 私网与跨机访问

最少配置是让服务器仅监听回环，通过个人 SSH 账户建立端口转发。远端照常运行 `./board serve`，每台客户端可执行以下命令。

```sh
ssh -N -L 127.0.0.1:18728:127.0.0.1:18728 your-server
```

客户端浏览器打开本机转发地址。CLI 使用客户端平台的同一程序，设置 `TRACKER_URL=http://127.0.0.1:18728` 后执行 `./board overview`。客户端不启动调度器。共享主机上的其他本地用户也可能访问回环，建议始终启用令牌。

需要固定域名时，在私网或 VPN 中配置带认证的 HTTPS 反向代理。令牌可用 `openssl rand -hex 32` 生成，在仓库之外安全保存，使用权限受限的服务环境文件注入。启动时设置 `TRACKER_TOKEN`。代理转发到 `127.0.0.1:18728`，保留浏览器的原始 Host（含端口）与 Origin，允许 Authorization 和 Cookie 头。对 `/api/events` 关闭响应缓冲与缓存，读取超时设为大于 15 秒的心跳间隔。网页用令牌登录后获得 HttpOnly 会话，服务重启后需重新登录。令牌与地址分开传递。

```sh
export TRACKER_URL="https://tracker.example.net"
# 从本机受保护的环境载入 TRACKER_TOKEN
./board status
./board overview
```

也可用 `-addr <私网IP>:18728` 给受控网络内的 HTTPS 代理提供上游。程序自身提供 HTTP，CLI 仅接受回环 HTTP 或 HTTPS。避免明文传输令牌。单人版持有服务令牌的客户端共享项目管理权限，任务认领另有凭据。

## 看板和进展记录

- 项目总览显示任务统计和最新已发布进展。描述用于记录交付目标、验收条件和常用链接。里程碑作为 M1、M2 等任务，支持标题、说明、类别、负责人、截止日和前置任务。
- 在任务看板中按标题或编号搜索，按状态、类别和负责人筛选。显示菜单可以调整列宽、密度和卡片字段。点击卡片打开详情，复制 `/?project=1&task=2` 深链接。也支持 `taskId` 参数。关闭详情保留当前筛选及滚动位置。
- 鼠标拖动，或聚焦卡片按空格拿起、方向键移动、空格放下、Esc 取消。支持空列。展示顺序使用 `position`，按可见邻居的 ID 定位，未显示任务的相对顺序保持不变。没有可见邻居时插入列尾。认领在指定类别中按 `sortOrder` 和 ID 选择首张前置已完成的待办。
- 网页和 CLI 共用 `POST /api/call/<操作名>`。跨列和列内移动都校验任务版本与 `boardVersion`，在同一个事务里保存状态和位置。冲突返回 409。Zustand 保存界面状态和乐观操作，失败会回滚。SSE 发送失效通知，页面收到通知、恢复连接或重新可见时读取服务端快照。编辑冲突会显示最新内容，可保留当前草稿继续编辑。未提交的草稿保存在页面内存中，刷新或关闭页面会丢失。
- 进展与决定页可按模板新建草稿，确认后再发布。沿用 `项目进展 · YYYY-MM-DD` 标题约定，按标题中的日期、记录 ID 取最新 ACTIVE 记录。阶段、状态、硬截止、里程碑、证据、下一步、待做决定、负责人和检查日保留在记录正文中。决策可关联来源任务。

| 源状态 | 可执行操作 |
| --- | --- |
| TODO | 编辑、调整依赖或认领进入 IN_PROGRESS。认领需要负责人和已完成的前置。 |
| IN_PROGRESS | 追加阶段证据、说明原因进入 BLOCKED、退回 TODO 或带核验结果完成。 |
| BLOCKED | 编辑、恢复 IN_PROGRESS 或退回 TODO。保留历次阻塞和解除记录。 |
| DONE | 重新认领后可继续工作。已有非待办后续任务时，须先处理依赖关系。 |

## Codex CLI 示例

`./board tools` 查看操作清单。以下示例假设空库，实际操作按响应中的 ID 和版本替换。命令 JSON 可由标准输入传入。原看板的常用 Get 路径沿用，写入兼容目标是 CLI 的工具名称和参数，返回结构化 JSON。

```sh
./board call create_project '{"name":"评估实验","description":"复现基线并提交评估报告"}'
./board call create_tasks '{"projectId":1,"tasks":[{"title":"核对基线","category":"TEST"},{"title":"M1 · 评估报告","category":"DOC","dependsOnIndexes":[1]}]}'
./board get /api/projects/1/board
./board get /api/projects/1/dependencies
./board call claim_next_task '{"projectName":"评估实验","category":"TEST","assignee":"Codex"}'
./board call report_implementation '{"taskId":1,"summary":"完成冒烟测试","verificationResults":[{"name":"smoke","result":"PASSED"}]}'
./board get /api/projects/1/tasks/1
./board call complete_task '{"taskId":1,"expectedVersion":3,"summary":"复现成功","verificationResults":[{"name":"完整核验","result":"PASSED"}],"commitRef":"https://example.org/run/1"}'
./board call submit_knowledge_draft '{"projectId":1,"kind":"CONVENTION","title":"项目进展 · 2027-01-03","content":"阶段 · 写作\n里程碑 · M1\n最新证据 · #1 已验收\n下一步 · 整理报告\n下次检查 · 2027-01-06","sourceTaskId":1}'
./board call review_knowledge '{"projectId":1,"knowledgeId":1,"expectedRevision":1,"status":"ACTIVE"}'
./board overview
```

按 ID 编辑用 `update_project`、`update_task_details`、`set_task_dependencies`。阻塞用 `block_task`，传入 `taskId`、`reasonType`、`detail` 和可选 `blockingTaskIds`。通用 `update_task_status` 不能绕开完成和阻塞流程。完成至少一项核验，FAILED 拒绝完成，NOT_RUN 须解释原因。核验内容由操作者提供，服务不会替用户运行外部实验。

认领成功后 CLI 把凭据写在本机 `TRACKER_DATA/claims` 下，按服务地址隔离，后续自动附带。网页按站点保存在浏览器中。SQLite 仅存认领令牌的摘要。切换客户端、换域名或导入旧有进行中任务时如缺少凭据，核对任务后使用 `./board call reset_task_claim '{"taskId":1,"note":"交接原因"}'` 退回待办，再认领。正常迁移不复制旧管理凭据。

## 项目提醒与投递

进入项目的提醒页，添加标题、首次执行时间、IANA 时区、启用状态和投递目标。首次时间是该时区的独立首次执行点。后续可以每 N 个日历日按本地时刻执行，或指定星期几。星期日编号为 0。按日历计算夏令时变化，跳过不存在的重复时刻，重叠时刻只安排一次。关闭规则暂停该规则及待重试目标。

站内提醒显示在右上角铃铛里，可标为已读。Webhook 每行一个 URL，最多 10 个，需事先在服务进程配置允许的主机并重启。示例使用 `TRACKER_WEBHOOK_HOSTS=hooks.example.net`。配置页再次查看时隐藏 URL 路径和参数，保留原来的占位行即可沿用目标。以下示例仅创建站内提醒。

```sh
./board call save_rule '{"projectId":1,"enabled":true,"rule":{"title":"复核评估","firstAt":"2027-01-04T09:30","frequency":"weekly","localTime":"09:30","weekdays":[1,4],"timezone":"Asia/Shanghai","board":true,"webhooks":[]}}'
./board get /api/projects/1/reminders
```

后端每秒检查到期规则。先在一个事务中为每个目标写入唯一的 `(event_id,target)` 和下次时间，然后才尝试投递。停机时错过多个周期只补最近一次，旧的未尝试事件标为 skipped。已尝试但失败的目标按 5 秒起的指数退避重试，最长间隔一小时。成功目标保持已送达。每次请求超时 6 秒，不跟随重定向，只接受 2xx。网页展示下次触发和最近 200 条目标投递记录。

Webhook 是 JSON POST，含 `eventId`、`projectId`、`ruleId`、`title` 和 `due`（Unix 秒）。`Idempotency-Key` 与事件 ID 相同。网络投递提供至少一次语义。如果接收端处理后服务在记账前退出，重试可能再次到达，接收端需按事件 ID 幂等处理。对接 Slack 或日历可在接收端转换格式。

## 从 H2 一次性导入

支持 AI Project Board 4.0.0、Flyway V17 布局。只使用旧系统生成的一致性 ZIP 备份。转换期间需要 JDK 和匹配的 H2 JDBC 驱动，实测使用 JDK 27 及旧运行包内的 H2 2.5.252。运行命令的当前目录为本仓库根目录。

```sh
umask 077
work=$(mktemp -d)
# BOARD_JAR 和 BACKUP_ZIP 分别指定旧运行包和已完成的备份文件
unzip -p "$BOARD_JAR" 'BOOT-INF/lib/h2-*.jar' > "$work/h2.jar"
java -cp "$work/h2.jar" migration/Export.java "$BACKUP_ZIP" "$work/board.export.json"
./board import -data "$work/rehearsal" "$work/board.export.json"
./board check -data "$work/rehearsal"
TRACKER_DATA="$work/rehearsal" TRACKER_ADDR=127.0.0.1:18739 ./board start -paused
TRACKER_URL=http://127.0.0.1:18739 ./board overview
# 两端都在本机且旧实例可读时，可选用 Python 3 做 API 对照
python3 migration/compare.py --old 18727 --new 18739
./board stop -data "$work/rehearsal"
```

导出器只解压临时副本，以只读方式打开，用户名 sa，默认空密码，可由 `H2_PASSWORD` 指定。中间格式为 `tracker-h2-v1`，列白名单见 [columns.txt](migration/columns.txt)。导入器拒绝非空库，在事务内按原 ID 回读每个字段、核对总数和外键。保留项目、任务、依赖、进展与决定、历史、阻塞事件、完成证据、核验结果和验收日志。原 `sort_order` 用作初始展示位置及认领顺序。旧时间戳保持原有本地时间文本。

API 对照辅助脚本覆盖当前活跃项目和每个项目最多 30 条已发布知识，导入时的数据库核验覆盖所有导出记录。迁移前冻结旧端写入，重新取得最终一致性备份，在全新的持久目录导入并先用 `-paused` 核验。复用原主机入口和端口可使原来的 `/?project=<id>` 书签继续工作。不要把演练库与生产库合并。

## SQLite 备份、恢复和服务器切换

```sh
# 原主机，可在线执行。使用新的目标文件名，父目录须存在。
umask 077
mkdir -p "$HOME/tracker-backups"
./board backup "$HOME/tracker-backups/checkpoint.sqlite"
# 通过受保护的通道将备份复制到新主机后，在新主机执行
export TRACKER_DATA="$HOME/questcounter-restored"
./board restore "$HOME/tracker-backups/checkpoint.sqlite"
./board check
./board start -paused
./board status
./board overview
./board get /api/projects/1/reminders
```

`backup` 通过 SQLite `VACUUM INTO` 生成包含已提交 WAL 内容的一致性副本。备份和恢复均核验完整性、外键并拒绝覆盖目标。目标文件系统须支持同目录硬链接。切换步骤如下。

1. 用一次在线备份演练恢复，核对项目、任务、关键证据、规则、下次触发和待重试目标。保持新实例调度暂停，禁止客户端写入演练库。
2. 切换窗口先暂停客户端写入，停止旧服务并禁止自动重启。用旧数据目录再生成一个新的最终备份，避免引入演练以来的进度和投递差异。
3. 停止演练实例，将最终备份恢复到另一个空目录。配置原令牌、目标主机白名单及 HTTPS 入口，再次 `check` 并以 `-paused` 启动读回核验。
4. 确认旧端已停，在新目录执行 `./board stop` 和 `./board start`，或重启服务管理器且移除 `-paused`。检查投递结果，切换客户端地址。始终只保留一个活跃调度器。
5. 需要回退时先停止新端。若新端已写数据或投递，先取新备份核对差异，避免用旧快照直接重放。

## 首版范围与测试

当前面向个人单实例。保留日常 CLI，不提供完整 MCP 服务器、角色权限系统、Git Explorer、仓库扫描和工作流设计器。提醒在同一进程内顺序发送，适合少量个人规则。共享服务应只授予可信用户访问。没有在仓库中附带个人数据库或任何真实项目样本。

```sh
make build
go test -race ./...
go vet ./...
(cd web && npm test)      # 使用已安装的 Chrome
python3 scripts/restart_test.py
python3 scripts/measure.py
```

测试用临时目录和回环接收端。Go race 检测需要本平台 C 工具链。核对第三方许可可执行 `./board licenses`。
