# 向晴 · Sunward

离开了一份工作，你依然拥有自己的生活。在下一段旅程开始之前，先好好照顾自己。

向晴是一款可以自己部署的中文个人任务管理工具。你可以从每天出门走半小时开始，也可以把想去的岗位拆成学习目标，把做过的项目整理进下一份简历。

[快速开始](#快速开始) · [免 Docker 启动](#免-docker-启动) · [Docker Compose 部署](#docker-compose-部署) · [使用手册](docs/guide.md) · [服务器部署](DEPLOY.md) · [参与开发](CONTRIBUTING.md) · [Apache-2.0](LICENSE)

![向晴首页，展示今日安排、成长树和近期成果](docs/images/home.png)

## 可以用它做什么

| 场景 | 功能 |
| --- | --- |
| 安排今天 | 按目标分组的任务看板、重复计划、专注计时、只看一件 |
| 回顾成长 | 自定义日期范围、学习交付报告、项目进展、成长树和微小成就墙 |
| 寻找工作 | 从 JD 文字或截图整理岗位，跟进投递、多轮面试与复盘，生成职业技能地图 |
| 打磨简历 | 导入 PDF、Word 和图片，从成长记录选择素材，核对 AI 建议，为不同岗位分别导出 PDF 或 DOCX |
| 照顾生活 | 心情日历、生活盲盒、写给未来的自己、失业金申领指南和 12 款休闲小游戏 |

<details>
<summary>查看目标看板和 AI 简历工作室</summary>

![每个目标都有独立的看板](docs/images/board.png)

![简历工作室按岗位要求整理经历](docs/images/resume.png)

</details>

## 快速开始

两种方式运行同一套前端、API 和定时任务。已有源码时，直接在 `sunward` 目录下选择一条命令运行即可。

| 使用场景 | 启动命令 | 需要准备 |
| --- | --- | --- |
| 自己的 Mac 或 Linux 电脑 | `bash deploy-local.sh` | 推荐 Node.js 24，带 npm 即可 |
| 长期运行的服务器或已装 Docker 的电脑 | `bash deploy-docker.sh` | Docker、支持 `--wait` 的 Compose 插件、Bash 和 OpenSSL |

第一次获取源码可[下载 ZIP](https://github.com/Gloria12138/sunward/archive/refs/heads/main.zip) 后解压进入目录，或用 Git 克隆。

```bash
git clone https://github.com/Gloria12138/sunward.git
cd sunward
```

启动成功后打开 [向晴首页](http://127.0.0.1:4317) 注册个人账号，或先试试[体验空间](http://127.0.0.1:4317/?demo=1#home)。体验数据刷新后重置。日常计划按北京时间执行，需要服务持续运行。站内提醒还需要页面处于前台。

### 免 Docker 启动

在 macOS 或 Linux 终端中，用普通用户执行下面这一行。Mac 也可直接用 `zsh deploy-local.sh`。

```bash
bash deploy-local.sh
```

- **首次运行**需要联网。脚本检查 Node.js（最低 22.18），优先使用项目指定的 pnpm 11.25.0，也可通过 npm 临时调用。随后安装锁定的依赖、构建前端、初始化 PostgreSQL 17、执行迁移并启动 API 和定时任务。无需手动建表。
- **数据库**默认使用适配 Apple Silicon、Intel Mac 和 Linux x64 / arm64 的内置 PostgreSQL，仅监听本机。请勿用 `sudo` 启动。已有独立 PostgreSQL 17 时，可在 `.env.local` 填写专用数据库的 `DATABASE_URL`，脚本将跳过内置数据库。账号需有建表权限。
- **停止和重启**时，前台运行的服务用 `Ctrl+C` 停止。源码和依赖没改时，用 `bash deploy-local.sh --skip-build` 快速启动。更新代码后请先停止旧服务，再运行不带参数的完整命令。
- **Mac 后台运行**可在首次成功构建并停止前台服务后，双击 `启动向晴.command`。双击 `停止向晴.command` 停止后台服务。双击方式适用于默认配置，详见[使用手册](docs/guide.md)。重复启动已经运行的本机服务会显示访问地址。
- **数据和配置**默认在 `.local/` 和可选的 `.env.local`，请勿提交或公开。使用内置数据库时，请在服务完全停止后备份整个 `.local/`，包含数据库和配套的 `pgpass`。自备数据库请单独备份。

<details>
<summary>自定义本机端口或接入已有数据库</summary>

只有需要调整默认值时才创建 `.env.local`。可参考 [.env.local.example](.env.local.example)，系统环境变量优先。网页端口默认 `4317`，内置数据库端口默认 `55437`。例如下面的配置将网页地址改为 [http://127.0.0.1:4320](http://127.0.0.1:4320)。

```dotenv
PORT=4320
PG_LOCAL_PORT=55440
# 使用已创建的专用数据库时，取消下一行注释并替换连接信息
# DATABASE_URL=postgresql://sunward:YOUR_PASSWORD@127.0.0.1:5432/sunward
```

</details>

### Docker Compose 部署

先启动 Docker Desktop 或 Docker Engine，确认 `docker compose version` 和 `docker info` 能正常执行。此方式无需在宿主机安装 Node.js 或 PostgreSQL。

```bash
bash deploy-docker.sh
```

脚本会自动生成 `.env`，构建并在后台启动 Web、应用和 PostgreSQL 三个容器。应用容器同时运行 API 和定时任务。默认仅本机可访问。服务器请按 [ECS 部署指南](DEPLOY.md) 配置 SSH 隧道或 HTTPS，公开访问前请注意默认允许访客注册。

| 操作 | 命令 |
| --- | --- |
| 查看状态或日志 | `docker compose ps` 或 `docker compose logs --tail=80` |
| 停止并保留数据 | `docker compose stop` |
| 再次启动 | `docker compose start` |
| 备份数据库 | `bash scripts/backup.sh`，另请妥善备份 `.env` |
| 更新后重新构建 | `bash deploy-docker.sh` |

### 常见问题

- **遇到“缺少 docker”**　不使用容器时直接执行 `zsh deploy-local.sh` 或 `bash deploy-local.sh`。请整行执行，末尾不用加反斜杠 `\`。
- **原命令还能用吗？**　`bash deploy.sh` 和 `zsh deploy.sh` 会优先识别已有部署。新目录有 Docker 命令时选 Compose，否则选本机。两套配置并存时，请用 `--local` 或 `--docker` 明确选择。`--domain` 和 `--private` 仍走 Docker。
- **端口被占用**　先确认原服务是否已在运行。两套部署默认都使用 `4317`。本机模式可在 `.env.local` 修改 `PORT`，Docker 模式可在 `.env` 修改 `SUNWARD_PORT`。
- **检查服务是否正常**　打开 [健康检查](http://127.0.0.1:4317/api/health)，`api` 和 `worker` 都为 `true` 表示 API 与定时任务正常。
- **切换后看不到原数据**　内置数据库在 `.local/postgres`，Docker 使用 `sunward_data` 卷，二者独立且不会自动同步。请重新启动原部署或按[部署指南第 08 节](DEPLOY.md)迁移。请保留 `.local/`、`.env` 和数据卷，避免执行 `docker compose down -v`。

## AI 和数据

- 对已有目标说“在创业项目下边创建几个任务，开发部署向晴任务管理系统”。助手先预览规划的每一步，确认后批量加入同一个目标。模型不可用时也能识别“开发并部署”等组合动作。
- 站点可选配[向晴免费 AI](DEPLOY.md#05免费模型与个人-api-key)。文字依次尝试智谱 GLM-4.7-Flash、GLM-4.6V-Flash，识图从 GLM-4.6V-Flash 开始。智谱不可用时优先尝试百炼北京 Qwen3.8-Flash 的赠送额度，最后由 DeepSeek Flash 付费兜底。百炼默认跳过，需先在平台开启「免费额度用完即停」并在后端设置到期日。站点月度预算只用于 DeepSeek。普通账号每天 10 次，体验空间每个 IP 每天 3 次。站点密钥只供后端使用。个人密钥直连和浏览器本地规则不占用公共额度。
- AI 助手支持新建、搜索、切换或删除对话。Enter 发送，Shift + Enter 换行。个人空间的对话和待确认草稿按账号加密保存在当前浏览器，体验空间刷新即清空。
- 对话可按条或整段复制，确认创建前可复制目标与任务清单，确认后只留一句结果。开启「深度思考」可查看模型返回的思考内容，也可以单独复制。向晴免费 AI 默认开启，使用个人密钥时可手动开启。思考会增加耗时和 Token 用量。

- 在「AI 助手」输入“帮我创建几个目标：创业项目、健康（每天散步30分钟，每周1、3、6健身）、学习”。也支持粘贴编号清单。默认只创建目标，可勾选任务和定时计划并自动关联。[查看示例](docs/guide.md#用对话一次创建多个目标)

- 无需 API Key 即可使用任务管理、简历编辑、导出、浏览器本地规则和截图文字识别。仓库不包含模型权重。
- 可在「空间设置 → 对话助手与 API Key」配置支持的国内模型，或自行配置本地模型。个人 API Key 只保存在当前浏览器。公共模型通过向晴服务器转发，个人密钥由浏览器直连服务商。发送前请核对材料并移除敏感信息。
- 个人账号的数据保存在自托管数据库中。原始简历文件在浏览器解析，保存后的简历正文包含在个人空间导出和数据库备份中。请妥善保管备份。

## 技术与开发

前端使用 React、TypeScript、Vite、Radix UI 和 dnd kit。后端使用 Fastify、Drizzle 和 PostgreSQL。独立 Worker 负责任务调度。详见 [开发与验证](CONTRIBUTING.md)。

## 许可

除另有标注的部分，向晴采用 [Apache License 2.0](LICENSE)。[小游戏](client/games/LICENSE) 保留 MIT 许可。简历工作室参考了 [resume-jd-optimizer-cn](https://github.com/coinluu/resume-jd-optimizer-cn) 和 [resume-skills](https://github.com/Chasen-Liao/resume-skills) 的工作流程，PDF 使用 Noto Sans SC 字体。详见 [NOTICE](NOTICE) 和 [第三方声明](public/studio/NOTICE.txt)。
