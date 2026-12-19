# 向晴 · 阿里云 ECS 部署指南

适合个人使用的 2 vCPU、8 GB Linux 服务器。本文以全新 Ubuntu 24.04 LTS 为例，使用 Docker Compose 运行前端、后端、定时任务和 PostgreSQL。AI 通过所选服务的 API 运行，无需在服务器上安装模型或 GPU 驱动。

> **最快路径**　上传并解压源码，进入 `sunward` 目录，运行 `bash deploy-docker.sh`。通过 SSH 隧道访问，点「登录 / 注册」创建个人账号。体验空间仅在浏览器内存运行，刷新恢复示例。Mac 数据不会自动上传。

## 01　先选访问方式

| 使用情形 | 访问入口 | ECS 入站端口 |
| --- | --- | --- |
| 先体验、自己用、暂时没有域名 | Mac 打开 SSH 隧道，浏览器访问 `http://127.0.0.1:14317` | 只允许自己的来源 IP 访问 SSH，通常是 TCP 22 |
| 希望手机也能直接访问 | 自己的域名，Caddy 自动申请和续期 HTTPS 证书 | 保留受限 SSH，另开放 TCP 80 和 443 |

推荐先按私有模式走通第 02 至 05 节。需要域名时再做第 06 节。两种模式使用同一数据库，切换无需搬家。

- 在阿里云控制台找到 ECS 实例所绑定的安全组，检查入方向和操作系统防火墙。保留可用的 SSH 连接，新开一个终端验证后再收紧规则，避免把自己锁在服务器之外。参见[阿里云安全组规则](https://help.aliyun.com/zh/ecs/user-guide/add-a-security-group-rule)。
- **无需对公网放行 4317、5432、8090 或 2019。** 默认入口只绑定服务器的 `127.0.0.1`。数据库和 API 不单独映射到宿主机。
- 服务器需要能解析 DNS、同步时间、拉取 Docker Hub 镜像并访问 npm 包仓库。使用个人 API Key 时，浏览器需要能通过 HTTPS 直连所选服务。建议为镜像、构建缓存、数据库与备份预留至少 10 GB 可用磁盘，按实际增长扩容。
- 每个账号拥有独立的个人空间。公开域名会开放访客体验和注册，请按需限制访问范围。

## 02　安装 Docker

先通过 SSH 进入 ECS。以下示例中的 `ecs-user@203.0.113.10` 是占位值，请换成实际用户名和公网 IP。若使用 SSH 密钥，可在 Mac 的 `~/.ssh/config` 配置主机别名，或为 `ssh` 和 `scp` 加上 `-i 私钥路径`。

**从 GitHub 准备源码**　可在本机克隆项目，进入仓库根目录后只导出 Git 已跟踪的文件。这样生成的压缩包带有下文要求的 `sunward/` 前缀。GitHub 页面直接下载的 ZIP 顶层目录通常带有分支名。

```bash
git clone https://github.com/Gloria12138/sunward.git
cd sunward
git archive --format=zip --prefix=sunward/ -o ../sunward-source.zip HEAD
cd ..
```

**Mac 终端**，在源码压缩包所在目录执行。传输前可用 `shasum -a 256 sunward-source.zip` 记录摘要，传输后与服务器上的 `sha256sum` 对比。

```bash
ECS=ecs-user@203.0.113.10
scp sunward-source.zip "$ECS:~/sunward-source.zip"
ssh "$ECS"
```

**ECS 终端**，先确认系统与现有服务。以下命令假定有 sudo 权限，已经是 root 时可省略 sudo。先将压缩包放到 `/opt`，再进入管理员终端。后续服务器命令都在管理员终端里运行。

```bash
cat /etc/os-release
uname -m
free -h
df -h /opt
sha256sum "$HOME/sunward-source.zip"
sudo install -m 600 "$HOME/sunward-source.zip" /opt/sunward-source.zip
sudo -i
```

**已有 Docker 的服务器**先执行下方检查。若 Docker 正常、Compose 支持 `--wait` 且已安装 `openssl`、`curl`、`unzip`，直接跳到第 03 节。建议使用当前受支持的 Docker Engine 和 Compose 插件。兼容性可查阅 [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)。

```bash
docker version
docker compose version
docker compose up --help | grep -- --wait
command -v openssl curl unzip
```

**全新的 Ubuntu 24.04** 可以用下列命令安装 Docker。若系统是 Alibaba Cloud Linux、CentOS、Debian，或机器已有面板管理的 Docker，请按对应系统的说明安装或复用现有服务。不要在已有生产容器的服务器上直接卸载 Docker。参见 [Docker 官方 Ubuntu 安装指南](https://docs.docker.com/engine/install/ubuntu/)。

```bash
apt-get update
apt-get install -y ca-certificates curl unzip openssl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
docker version
docker compose version
```

## 03　一键启动

在 ECS 上首次安装前确认 `/opt/sunward` 没有同名项目，`docker volume ls` 中没有其他应用使用 `sunward_data`。已有向晴请按第 09 节升级。

```bash
cd /opt
unzip -q -n sunward-source.zip
cd /opt/sunward
bash deploy-docker.sh
```

首次构建需要下载镜像和依赖，请保持网络可用。部署脚本会生成权限为 `600` 的 `.env`，写入独立的数据库密码、旧版空间绑定码，自动建表、启动应用并等待健康检查。脚本不修改安全组、系统防火墙或 DNS。再次运行沿用现有配置和数据卷。

```bash
cd /opt/sunward
docker compose ps
curl -fsS http://127.0.0.1:4317/api/health
```

预期有 `web`、`app`、`database` 三行，状态均为 `healthy`。健康接口的 `api` 和 `worker` 均为 `true`，`heartbeat` 会更新。需要登录的接口在未解锁时返回 401 属于正常情况。

**仅升级旧系统时需要绑定码**。原服务器的 `SUNWARD_PASSWORD` 可以将旧个人数据绑定到一个账号。请在自己的私密终端查看。新部署直接注册。

```bash
grep '^SUNWARD_PASSWORD=' /opt/sunward/.env
```

> **立即备份 `.env`**　建议把它保存到加密的密码库，和数据库备份分开存放。请勿截图分享、上传到 GitHub 或粘贴到聊天中。`docker compose config` 可能打印出密码和绑定码，检查配置请使用 `docker compose config --quiet`。

## 04　从 Mac 登录

在 **Mac 新开一个终端窗口** 运行以下命令，保持窗口打开。示例使用本机 14317 端口，可以与正在运行的 Mac 版向晴 4317 共存。

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:14317:127.0.0.1:4317 ecs-user@203.0.113.10
```

1. 浏览器打开 [服务器上的向晴](http://127.0.0.1:14317/)，点「登录 / 注册」。[Mac 本机版](http://127.0.0.1:4317/) 使用独立的数据。
2. 新用户点「注册新账号」。原用户点「绑定原空间」，填入第 03 节的绑定码，并设置登录账号和新密码。绑定只能成功一次。登录会话有效期为 7 天。
3. 在「更多功能 → 定时任务」创建每天健身 60 分钟的计划，关联「健康生活」。把生成时间设为北京时间接下来的几分钟，把开始时间设为实际打算健身的时刻。保存后关掉网页，过了生成时间再打开看板，应出现一张任务卡。
4. 在「空间设置」可以查看调度状态或点「退出登录」。隧道按 Ctrl+C 断开即可，服务器的定时任务继续运行。下次在 Mac 重开隧道即可访问。

生成时间按 **Asia/Shanghai** 计算，默认每天 00:00。后台约每 10 秒检查一次，按计划和发生日期去重。服务中断恢复时只补当天已到期的卡片。站内提醒需要页面在前台，后台生成任务不依赖浏览器。

## 05　免费模型与个人 API Key

**向晴免费 AI（可选）**　为站点单独创建智谱「模型标准 API」密钥，按需添加 DeepSeek 官方密钥和阿里云百炼北京地域密钥。将 `SUNWARD_ZHIPU_KEY`、可选的 `SUNWARD_DEEPSEEK_KEY` 和 `SUNWARD_BAILIAN_KEY` 写入受限的 `.env`（本机启动用 `.env.local`），仅在服务器填写真实值。不要使用前端环境变量、仓库示例文件或聊天传递密钥。Compose 执行 `docker compose up -d --no-deps --build --wait app` 更新已有后端，前端有改动时按第 03 节一起更新。本机安装重启服务生效。

也可仅在后端只读挂载密钥目录，设置容器内的 `SUNWARD_AI_DIR` 指向该目录，每个密钥单独保存为一个文件，文件名为 `zhipu`、`deepseek`（可选）和 `bailian`（可选）。启用目录后以文件为准，限制为容器运行用户可读。更换百炼账号或密钥前，先清空下方的免费额度到期日并重启，重新核对新账号的停用开关。不要打印完整的 Compose 配置、环境变量或请求头。

**调用顺序**　启用智谱密钥后，公共文字请求先尝试免费的 GLM-4.7-Flash，再尝试同样免费的 GLM-4.6V-Flash。图片仅从[支持图像和文字的 GLM-4.6V-Flash](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.6v-flash) 开始。智谱不可用时，依次尝试已确认赠送额度的百炼北京 `qwen3.8-flash` 和付费的 DeepSeek `deepseek-flash`。普通用户无需填写密钥，付费开销由站点承担。没配智谱时不启用公共 AI。使用个人密钥时由浏览器直连个人服务，不转用公共密钥。

**百炼仅使用赠送额度**　升级后仅配置密钥会跳过百炼。先在[北京地域免费额度](https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota)确认同一账号的 `qwen3.8-flash` 有可用余量，开启该型号的「免费额度用完即停」，等开关生效后再把控制台的到期日填入 `SUNWARD_BAILIAN_FREE_UNTIL`（格式 `YYYY-MM-DD`），重建后端容器或重启本机服务。没有额度、无法打开开关或无法确认时，保持此项为空。旧版的百炼付费线路已移除。

向晴在到期日的北京时间零点起跳过百炼，日期缺失或格式有误时也会跳过。提前用尽时，收到百炼返回的 `403 AllocationQuota.FreeTierOnly` 会转到 DeepSeek，当前服务进程随后跳过百炼。新增赠送额度后重新核对开关和日期，再重启。向晴无法读取平台开关，也不会自动领取额度。若在百炼控制台关闭开关，可能产生站内预算以外的费用，请先停用向晴的百炼线路。详见[免费额度规则](https://help.aliyun.com/zh/model-studio/new-free-quota)。

**切换条件**　服务商限流、余额不足、超时、部分网络故障、模型不可用或服务端故障会触发切换。上游返回 401、402 时跳过同一平台的后续模型。无效输入、内容拒绝和向晴自己的限流不会触发付费重试。切换可能把同一份材料交给多家服务商，请在发送前遮挡敏感信息。上游请求超时也可能计费。

普通账号每天 10 次，体验空间每个 IP 每天 3 次，每分钟最多 5 次。公共对话、简历优化、岗位识别、技能地图和测试连接共享额度。向上游发起请求时扣一次，失败也计入，切换不重复扣减。本地目标识别和浏览器 OCR 不消耗额度。北京时间零点重置，重启不会清零。限流表只保存按日散列的标识、调用时间和月度估算，不记录原始 IP、聊天、待识别材料或密钥。使用反向代理时覆盖 X-Real-IP 并限制应用端口只允许受信代理访问。

**内测账号**　数据库管理员核对已注册的账号后，可将该行 `sw_users.ai_unlimited` 设为 `true`，恢复为 `false` 即可取消。只对该账号的公共 AI 和本地模型免除每日、每分钟次数限制。服务端每次从有效会话读取权限，刷新页面可更新显示。注册默认关闭，体验空间不继承。登录保护、本地模型并发限制、全站付费备用预算和服务商限制仍然有效。

**深度思考**　公共对话默认启用，可以在输入框关闭。模型返回的思考内容只在当前页面展示，不保存在站点数据库，也不加入下一轮请求。代理需允许流式响应。思考计入输出用量。请分别核对 [DeepSeek 价格表](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 和[百炼价格表](https://help.aliyun.com/zh/model-studio/model-pricing)。

**站点预算**　`SUNWARD_AI_BUDGET` 为站点 DeepSeek 的月度估算上限，单位为元。升级时保留本月已累计的备用费用。开源配置默认 30，设为 0 关闭 DeepSeek，智谱及已配置的百炼免费线路仍可用。若希望每月预算约为 50 元，可设置 `SUNWARD_AI_BUDGET=50` 后重建后端容器。该值不会触发扣费或充值。北京时间每月一日重新计数，月底未消费的站内预算不结转。厂商余额和账单由各自平台管理。

每次请求 DeepSeek 前临时预留 0.25 元。用服务商返回的 Token 数按未命中缓存估价，DeepSeek 按北京时间工作日高峰及空闲费率估算，工作日法定节假日保守按普通工作日处理。明确的请求拒绝会释放预留，超时等没有用量回执的情况保留预留。剩余预算不足以预留时会停止本次付费切换，免费模型仍可用。达到预算约 80% 时记录日志。站内估算与实际账单可能有差异，请同步设置平台费用告警并在调价时复核 `server/aiQuota.ts`。

在「AI 助手 → 配置 API Key」或「空间设置 → 对话助手与 API Key」选择服务。本机已有模型文件时可使用免费 Qwen。Compose 默认不捆绑推理服务。需要本地模型时，请另行运行受信任的内网模型服务，支持 OpenAI 兼容的 `/chat/completions` 和 JSON Schema，在 `.env` 中配置 `LOCAL_MODEL_URL` 与 `LOCAL_MODEL_NAME` 后重新部署。不要将推理端口映射到公网。未配置时可使用「本地规则」。

本地免费模型默认每分钟 5 次、每日 50 次，北京时间零点重置，登录用户按账号、体验用户按 IP 统计。测试连接计入额度。一次同时处理一条请求，超过上限回复“已超出限制”。使用单进程内存计数，重启后清零。

| 服务 | 推荐起点 | 密钥与地域 |
| --- | --- | --- |
| 阿里云百炼 · 北京 | `qwen3.8-flash` | [获取 API Key](https://help.aliyun.com/zh/model-studio/get-api-key)，选择北京地域，个人密钥需自行确认余量和「免费额度用完即停」 |
| DeepSeek | `deepseek-flash` | 参照 [DeepSeek 开发文档](https://api-docs.deepseek.com/zh-cn/) 创建对应平台的密钥 |
| 智谱开放平台 | `glm-4.7-flash` | [免费识图型号](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.6v-flash)与对话共用平台密钥 |

模型服务和型号只可从国内清单中选择。先列出免费免密钥的本地选项，再列出有免费模型或额度的平台，其余国内平台随后列出。平台免费选项也需要申请密钥，额度和费用以服务商为准。讯飞使用 APIPassword，魔搭使用 Access Token。

1. 选服务，核对地址和模型名称。只粘贴 API Key 本身，不加 `Bearer ` 前缀。阿里云 ECS 的 AccessKey、SSH 私钥、网站登录密码都不能用作模型密钥。
2. 「测试识图」只发送随机数字图，截图也可选择浏览器本地文字识别。点击「测试连接」后，服务会收到固定示例“明天散步 20 分钟”，用于检查授权和结构化输出。测试可能产生模型费用，不会新增任务，也不会保存配置。
3. 测试通过后点击「保存配置」。发送“从明天起，每天晚上七点健身一小时”，核对目标、时间与频率，点击「确认创建」。聊天里的「本次处理」会标明实际使用的服务或本地规则。
4. 再次打开设置时不显示原密钥。同一服务留空可保留原密钥，填写新值可以替换。切换服务必须重新填写。点击「移除 API Key」并确认，当前浏览器的该账号恢复默认服务。若密钥泄露，请到模型平台撤销旧密钥，应用内移除不会撤销服务商处的授权。

**隐私范围**　个人 API Key 仅加密保存在当前浏览器，按账号区分。浏览器直连所选服务商，向晴后端不接收密钥。体验空间只在当前页临时使用，刷新后清除。换浏览器、站点地址或设备后请重新填写。所选服务需允许浏览器跨域直连。若模型权限、地区或跨域限制导致失败，请切换服务或使用本地识别。

启用后，点击发送会将原话、候选分句、最多四条最近对话（每条最多 200 个字符）和待确认任务名提交给所选服务。只发送当前对话的上下文。更换配置后再次发送会排除此前的消息，待确认任务名仍会一并提交。点「新对话」可从空白上下文开始。个人空间的历史记录与待确认卡片按账号加密保存在当前浏览器，清除站点数据后无法恢复。体验空间刷新后清空。不自动上传整个看板或成果手记。未启用模型、模型请求超时或响应异常时，可用本地规则处理常见任务。

旧版的自定义网关配置不再生效。若旧服务或型号未收录，页面会停用旧配置并提示重新选择。管理员只能配置可信的本机或内网推理服务，型号须在 shared/domestic.ts 的 localModels 中，并确认实际加载的权重与型号一致。完整平台及维护说明见 [使用手册](docs/guide.md)。

## 06　可选的域名与 HTTPS

1. 准备可用域名，将下例 `tasks.example.com` 换成自己的小写完整域名。在 DNS 中添加指向 ECS 公网 IPv4 的 A 记录。若存在 AAAA 记录，确保 IPv6 也能到达这台机器。使用中国内地地域提供公开网站时，请先按[阿里云网站备案指南](https://help.aliyun.com/zh/icp-filing/basic-icp-service/getting-started/quick-start-for-icp-filing-for-personal-websites)核对并完成适用的接入和备案要求。
2. 在安全组和系统防火墙中允许 TCP 80、443 入站。通过 `ss -lntp` 检查这两个端口是否已有服务。若已有 Nginx 或面板占用，请先用私有模式，避免停掉已有网站。
3. 用下列命令切换。脚本将域名和两个 Compose 文件的组合写入 `.env`。Caddy 启动后会自动处理证书和 HTTP 跳转，证书保存在独立卷中。签发需要 DNS 正确并能从外网访问，详见 [Caddy 自动 HTTPS](https://caddyserver.com/docs/automatic-https)。

```bash
cd /opt/sunward
getent ahosts tasks.example.com
bash deploy-docker.sh --domain tasks.example.com
docker compose logs --tail=60 web
curl -fsS https://tasks.example.com/api/health
```

在外部网络打开 `https://tasks.example.com`，确认证书有效，重新登录。此模式的会话 Cookie 带有 Secure 属性。建议使用独立的长密码。容器健康检查通过仅表示内部进程正常，请单独验证公网证书和访问。

**切回私有模式**会撤销此 Compose 项目的公网映射，保留数据。切换后检查安全组，按需收回专为本项目放行的 80、443，再按第 04 节访问。

```bash
cd /opt/sunward
bash deploy-docker.sh --private
docker compose ps
```

## 07　资源、持久化和配置

| 容器 | 用途 | CPU 上限 | 内存上限 |
| --- | --- | --- | --- |
| `web` | Caddy 托管 React 静态资源、同源转发 API、可选 HTTPS | 0.30 核 | 256 MiB |
| `app` | Node.js 24、Fastify、数据库迁移、独立定时进程 | 1.00 核 | 1 GiB |
| `database` | PostgreSQL 17、目标与任务、计划、账号与会话 | 0.70 核 | 1 GiB |

运行时配置的容器上限合计 2 核、2.25 GiB。容器按需使用内存。PostgreSQL 设置 `shared_buffers=128MB`、`work_mem=4MB`、最多 40 个连接。Node 每个进程的老生代上限为 320 MiB。每个容器的日志按 8 MiB 滚动，最多 3 份。镜像构建和 Docker 引擎也会使用资源，上述限制只适用于运行中的服务。

上限不含单独部署的本地推理服务。新版多账号系统尚未在 ECS 上压测。可用以下命令检查资源。

```bash
cd /opt/sunward
docker stats --no-stream $(docker compose ps -q)
docker system df
df -h /var/lib/docker
```

**持久化**　数据库在命名卷 `sunward_data`。`sunward_caddy_data` 与 `sunward_caddy_config` 保存 Caddy 的状态。容器采用 `unless-stopped` 重启策略。服务正常运行时，Docker 服务随系统启动即可恢复容器。手动停止后需要手动启动。

**配置文件**　服务器使用 `/opt/sunward/.env`。请保留一行一个 `名称=值` 的格式，避免在值外添加引号或行尾注释。修改后再执行 `bash deploy-docker.sh`。请保留项目名 `sunward`。

| 变量 | 含义与注意事项 |
| --- | --- |
| `SUNWARD_PASSWORD` | 仅用于绑定旧数据库中的个人空间，请妥善保管。 |
| `PG_SECRET` | PostgreSQL 初始化密码。数据库已初始化后，仅改此行不会修改数据库用户口令。请保留原值。 |
| `LOCAL_MODEL_URL`、`LOCAL_MODEL_NAME` | 可选，内网推理地址及模型名，例如 `http://llama:8080/v1` 和 `Qwen2.5-1.5B`。 |
| `LOCAL_MODEL_RPM`、`LOCAL_MODEL_DAILY` | 免费模型每分钟和每日额度，正整数，默认分别为 5 和 50。 |
| `SUNWARD_PORT` | 服务器回环地址端口，默认 4317。若改为 4318，将 SSH 隧道最右端也改成 4318。 |
| `SUNWARD_DOMAIN`、`COMPOSE_FILE` | 通过 `--domain` 和 `--private` 管理。直接运行 `bash deploy-docker.sh` 保留当前模式。 |

## 08　备份、恢复和迁移

### 备份服务器数据

```bash
cd /opt/sunward
bash scripts/backup.sh
ls -lht backups
```

备份脚本在线执行 [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)，生成 UTC 时间命名的 `backups/sunward-时间-进程号.dump`，检查归档目录后再写成最终文件。备份包含所有个人账号、定时计划和任务成果。不包含 `.env`、浏览器 API Key、未提交的草稿、折叠偏好和登录会话。

将 `.dump` 加密复制到服务器以外的位置，另外备份 `.env`。可每周在测试实例恢复一次，验证备份是否可用。可选的每日备份可在 root 的 `crontab -e` 添加下列一行，03:20 以服务器系统时区为准。脚本不自动删除历史备份，请检查容量并在确认异地副本后再整理旧文件。

```cron
20 3 * * * cd /opt/sunward && /bin/bash scripts/backup.sh >> /var/log/sunward-backup.log 2>&1
```

### 从可信备份恢复

> **恢复会替换全部账号与个人数据。** 先确认备份来源和恢复目标。若只想查看旧数据，请用另一台隔离服务器。不要对来源不明的数据库归档运行恢复命令。

1. 同机恢复保留现有 `.env`。新机先私有部署再恢复。若旧空间尚未绑定，升级前请先备份旧绑定码。
2. 确保数据库容器已运行，将备份放到 `/opt/sunward/backups`。下方文件名请换成实际名称。运行恢复脚本时不要有其他人写入或更新部署。
3. 脚本检查归档中的主要数据表，停止网页和应用，先为当前数据库创建一份备份，再通过 [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) 在单个事务中恢复并重启。若途中失败，先读报错和日志。数据库恢复失败时事务会回滚，若恢复成功而应用启动失败，应优先检查版本和配置。

```bash
cd /opt/sunward
docker compose ps
bash scripts/restore.sh --replace backups/实际文件名.dump
docker compose ps
```

重新登录，核对目标、任务数、计划的下次生成时间和密钥连接。进行主机切换时，验证完成后停用旧服务器的任务调度，避免两台机器各自生成一份新数据。

### 可选，将这台 Mac 的数据搬到 ECS

Mac 版和服务器版使用各自的数据库。若希望保留已有工作，请用 PostgreSQL 17 客户端导出。空间设置里的 JSON 适合阅读，当前没有自动导入 JSON 的入口。以下操作不会主动同步两边的数据。

在 Mac 版保持运行且暂时不编辑时，打开 Mac 终端进入正在使用的 `sunward` 项目根目录。需要 `pg_dump` 17，可通过已安装的 [Homebrew](https://formulae.brew.sh/formula/postgresql@17) 执行 `brew install postgresql@17`，只需要客户端工具，无需启动另一套数据库。已安装命令且位于 PATH 时直接使用 `pg_dump` 即可。默认端口是 55437。

```bash
umask 077
mkdir -p backups
PGDUMP="$(brew --prefix postgresql@17)/bin/pg_dump"
"$PGDUMP" --version
PGPASSWORD="$(cat .local/pgpass)" "$PGDUMP" -h 127.0.0.1 -p 55437 -U sunward -d postgres \
  --format=custom --no-owner --no-acl --exclude-table-data=public.sw_sessions --exclude-table-data=public.sw_ai_settings \
  -f "backups/mac-$(date +%Y%m%d-%H%M%S).dump"
ls -lht backups
```

该命令排除登录会话和旧版密钥。用 `scp` 把选定的文件发到 ECS 的登录用户目录。以下文件名和地址请替换。上传后在 ECS **登录用户的终端** 中执行后两行，将文件拷贝到私有备份目录。

```bash
scp backups/mac-实际时间.dump ecs-user@203.0.113.10:~/mac-import.dump
```

```bash
sudo install -d -m 700 /opt/sunward/backups
sudo install -m 600 "$HOME/mac-import.dump" /opt/sunward/backups/mac-import.dump
```

按上方恢复步骤，在 ECS 管理员终端执行 `bash scripts/restore.sh --replace backups/mac-import.dump`。该操作会覆盖云端的已有数据，适合首次迁移到空环境。重新登录，核对个人空间和日常计划，再在网页填入 API Key。确认导入无误后，妥善处理临时导出副本。

## 09　日常运维与升级

以下命令按需单独运行，均在 `/opt/sunward` 目录执行。

| 操作 | 命令 |
| --- | --- |
| 查看服务与健康状态 | `docker compose ps -a` |
| 查看近期运行日志 | `docker compose logs --tail=80 web app database` |
| 只重启应用及定时进程 | `docker compose restart app` |
| 暂停全部服务并保留数据 | `docker compose stop` |
| 恢复已创建的服务 | `docker compose up -d --wait` |
| 更新配置并重新构建 | `bash deploy-docker.sh` |
| 验证 Compose 配置，不打印密钥 | `docker compose config --quiet` |

> **从单用户版升级**　请先备份数据库并记录所用模型。首次启动新版会移除旧共享体验空间、旧对话预览和服务端模型凭据。保留原个人空间，使用第 03 节绑定码领取。个人 API Key 需在浏览器中重新配置。

**升级建议**　先备份数据库和 `.env`，保留旧版源码压缩包。下面假设新版可信源码已按第 02 节上传为 `/opt/sunward-source.zip`，其中只有 `sunward/` 源码目录，且不含 `.env`、备份和个人数据。先确认没有需要保留的本地源码改动。

```bash
cd /opt/sunward
bash scripts/backup.sh
unzip -t /opt/sunward-source.zip
unzip -o -q /opt/sunward-source.zip -d /opt -x 'sunward/.env' 'sunward/backups/*' 'sunward/.local/*'
bash deploy-docker.sh
docker compose ps
```

若构建失败，保留原数据和配置，查看日志。需要退回旧版时，使用旧版本源码及相匹配的部署配置。若数据库结构发生不兼容变化，先保存当前数据，再按第 08 节恢复升级前的备份。代码回退不会自动撤销数据库变更。

> **日常升级不要运行 `docker compose down -v`，也不要删除 `sunward_data`。** 移除数据卷会移除数据库。若程序提示已有数据卷且缺失密钥，请找回原始 `.env` 再继续。

## 10　常见问题

| 现象 | 排查与处理 |
| --- | --- |
| 拉取镜像或 pnpm 超时 | 在 ECS 上分别检查 `docker pull node:24-bookworm-slim`、`docker pull caddy:2-alpine`、`docker pull postgres:17-alpine` 和 `curl -I https://registry.npmjs.org/`。检查出站 DNS、HTTPS 及可信的镜像加速服务。恢复后重跑部署脚本。 |
| `unknown flag: --wait` | 安装或升级 Docker Compose 插件，确认使用 `docker compose`。 |
| `address already in use` | 检查 `ss -lntp`。私有模式可改 `SUNWARD_PORT` 并同步修改隧道。域名模式检查 80 和 443。 |
| 直接访问公网 IP 加 4317 无法打开 | 私有模式只接受本机连接。按第 04 节建立隧道，或按第 06 节切换域名。 |
| 域名打不开或证书迟迟未就绪 | 核对 A 和 AAAA 解析、安全组和防火墙、80/443 端口占用与 `docker compose logs --tail=80 web`。请勿在证书异常的页面输入密钥。 |
| 登录报 401、403 或 429 | 核对域名、账号和密码，连续失败后等一分钟再试。旧版网站密码用于绑定原空间。 |
| 任务没有生成 | 在空间设置检查调度状态。核对北京时间、生成时刻、重复星期、计划启停和目标归档状态，查看 `docker compose logs --tail=100 app`。已生成的同日卡片不会再次生成。 |
| 容器无法连接数据库 | 查看 database 日志和卷状态，检查磁盘、旧配置与 `PG_SECRET`。保留数据卷，避免随意更换密码。 |
| 测试模型报鉴权失败或额度不足 | 确认服务、地域、模型授权和账户额度。核对 `API Key` 所属平台。拒绝连接时还需检查浏览器到服务商的网络和跨域设置。 |
| 显示“本地规则” | 检查浏览器中的服务配置、本地模型地址、模型响应时间及格式。换设备后需要重新配置密钥。 |

**交付验收**　确认三项服务正常、访客看不到个人数据、个人空间能创建任务、关闭页面后每日任务按时出现、重新部署后任务仍在、备份可以恢复。配置真实密钥后，再用一条日常指令验证模型输出与预览。
