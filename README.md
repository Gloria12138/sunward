# 向晴 · Sunward

离开了一份工作，你依然拥有自己的生活。在下一段旅程开始之前，先好好照顾自己。

向晴是一款可以自己部署的中文个人任务管理工具。你可以从每天出门走半小时开始，也可以把想去的岗位拆成学习目标，把做过的项目整理进下一份简历。

[快速开始](#快速开始) · [使用手册](docs/guide.md) · [服务器部署](DEPLOY.md) · [参与开发](CONTRIBUTING.md) · [Apache-2.0](LICENSE)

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

### 使用 Docker Compose

在装有 Git、Bash、Docker Engine 和 Compose 插件的 Linux 主机上执行。部署脚本会生成本机配置，并启动前端、API、定时任务和 PostgreSQL。

```bash
git clone https://github.com/Gloria12138/sunward.git
cd sunward
bash deploy.sh
```

默认地址为 [http://127.0.0.1:4317](http://127.0.0.1:4317)。在远程服务器上部署时，请按 [部署指南](DEPLOY.md) 通过 SSH 隧道访问或配置 HTTPS。默认允许访客注册，公开访问前请确认访问范围并备份 `.env` 和数据库。

### 从源码运行

推荐 Node.js 24 和 pnpm 11。Apple Silicon Mac 首次运行会初始化本地 PostgreSQL 17。其他平台请先将 `DATABASE_URL` 设为专用 PostgreSQL 17 数据库的连接串，或使用上面的 Docker 方式。

```bash
git clone https://github.com/Gloria12138/sunward.git
cd sunward
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

启动后打开 [体验空间](http://127.0.0.1:4317/?demo=1#home)。示例数据仅供体验，刷新后重置。要保留自己的记录，请注册个人账号。默认使用北京时间。定时任务需要服务运行，站内提醒还需要页面处于前台。

## AI 和数据

- 无需 API Key 即可使用任务管理、简历编辑、导出、浏览器本地规则和截图文字识别。仓库不包含模型权重。
- 可在「空间设置 → 对话助手与 API Key」配置支持的国内模型，或自行配置本地模型。个人 API Key 只保存在当前浏览器。使用外部模型时，浏览器会把相应内容发给服务商。发送前请核对材料并移除敏感信息。
- 个人账号的数据保存在自托管数据库中。原始简历文件在浏览器解析，保存后的简历正文包含在个人空间导出和数据库备份中。请妥善保管备份。

## 技术与开发

前端使用 React、TypeScript、Vite、Radix UI 和 dnd kit。后端使用 Fastify、Drizzle 和 PostgreSQL。独立 Worker 负责任务调度。详见 [开发与验证](CONTRIBUTING.md)。

## 许可

除另有标注的部分，向晴采用 [Apache License 2.0](LICENSE)。[小游戏](client/games/LICENSE) 保留 MIT 许可。简历工作室参考了 [resume-jd-optimizer-cn](https://github.com/coinluu/resume-jd-optimizer-cn) 和 [resume-skills](https://github.com/Chasen-Liao/resume-skills) 的工作流程，PDF 使用 Noto Sans SC 字体。详见 [NOTICE](NOTICE) 和 [第三方声明](public/studio/NOTICE.txt)。
