#!/usr/bin/env bash
# Explicit "zsh deploy-docker.sh" bypasses the shebang.
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -Eeuo pipefail
cd "$(dirname "$0")"
umask 077
die() { printf '%s\n' "$*" >&2; exit 1; }
if [[ "${1:-}" == --help || "${1:-}" == -h ]]; then
  echo '用法：bash deploy-docker.sh [--private | --domain tasks.example.com]'
  exit 0
fi
command -v docker >/dev/null || die '找不到 Docker。免 Docker 启动请运行 bash deploy-local.sh。使用容器请先安装 Docker 和 Compose 插件，详见 DEPLOY.md。'
for tool in openssl awk; do command -v "$tool" >/dev/null || die "缺少 $tool，请先阅读部署文档。"; done
docker compose version >/dev/null 2>&1 || die '请安装 Docker Compose 插件，或运行 bash deploy-local.sh 免 Docker 启动。'
docker info >/dev/null 2>&1 || die '无法连接 Docker，请检查服务状态和当前用户权限。'
docker compose up --help | grep -- '--wait ' >/dev/null || die '请升级 Docker Compose 插件以支持 --wait。'
unset SUNWARD_PASSWORD PG_SECRET SUNWARD_DOMAIN SUNWARD_PORT COMPOSE_FILE COMPOSE_PROJECT_NAME
mode=keep
domain=
case "${1:-}" in
  --domain)
    domain="${2:-}"
    [[ $# == 2 && "$domain" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$ ]] || die '用法：bash deploy-docker.sh --domain tasks.example.com（请填自己的小写域名）'
    mode=public ;;
  --private) [[ $# == 1 ]] || die '请只传入 --private。'; mode=private ;;
  '') ;;
  *) die '可用参数为 --domain 域名 或 --private。' ;;
esac
existing=false
if docker volume inspect sunward_data >/dev/null 2>&1; then existing=true; fi
if [[ ! -e .env && "$existing" == true ]]; then
  die '发现已有的 sunward_data 数据卷。请恢复原 .env 后再启动，避免丢失原空间绑定码。'
fi
if [[ -L .env ]]; then die '请使用项目目录内的普通 .env 文件。'; fi
if [[ ! -e .env ]]; then
  printf 'COMPOSE_PROJECT_NAME=sunward\nSUNWARD_PORT=4317\n' >.env
fi
chmod 600 .env
get_setting() { awk -v key="$1" 'index($0,key "=")==1 {val=substr($0,length(key)+2)} END {print val}' .env; }
if [[ "$existing" == true && ( -z "$(get_setting PG_SECRET)" || -z "$(get_setting SUNWARD_PASSWORD)" ) ]]; then
  die '数据卷已存在，缺少数据库密码或原空间绑定码。请先恢复原 .env。'
fi
if [[ -z "$(get_setting COMPOSE_PROJECT_NAME)" ]]; then printf '\nCOMPOSE_PROJECT_NAME=sunward\n' >>.env; fi
[[ "$(get_setting COMPOSE_PROJECT_NAME)" == sunward ]] || die '请保留默认项目名称 sunward，以便识别原数据卷。'
tmp=$(mktemp .env.XXXXXX)
trap 'rm -f "$tmp"' EXIT
set_setting() {
  awk -v key="$1" 'index($0,key "=")!=1 {print}' .env >"$tmp"
  printf '%s=%s\n' "$1" "$2" >>"$tmp"
  mv "$tmp" .env
}
ensure_secret() {
  local value
  value=$(get_setting "$1")
  if [[ -z "$value" ]]; then
    value=$(openssl rand -hex "$2")
    set_setting "$1" "$value"
  fi
}
ensure_secret PG_SECRET 24
ensure_secret SUNWARD_PASSWORD 16
[[ $(get_setting SUNWARD_PASSWORD) =~ ^[A-Za-z0-9._~-]{12,}$ ]] || die '请使用至少 12 位随机绑定码，建议运行 openssl rand -hex 16。'
[[ $(get_setting PG_SECRET) =~ ^[A-Za-z0-9._~-]+$ ]] || die 'PG_SECRET 请使用 URL 安全字符。'
if [[ "$mode" != keep ]]; then set_setting SUNWARD_DOMAIN "$domain"; fi
domain=$(get_setting SUNWARD_DOMAIN)
if [[ -n "$domain" ]]; then set_setting COMPOSE_FILE compose.yaml:compose.https.yaml
else set_setting COMPOSE_FILE compose.yaml; fi
port=$(get_setting SUNWARD_PORT)
if [[ -n "$port" ]]; then
  [[ "$port" =~ ^[1-9][0-9]{0,4}$ && "$port" -le 65535 ]] || die '请检查 SUNWARD_PORT。'
fi
docker compose config --quiet
printf '正在构建并启动向晴…\n'
docker compose up -d --build --wait --wait-timeout 180 || {
  docker compose ps -a
  die '部署未完成，请查看 docker compose logs --tail=80 后重试。不要删除 .env 或数据卷。'
}
docker compose ps
if [[ -n "$domain" ]]; then
  printf '访问 https://%s ，首次签发证书可能需要一点时间。\n' "$domain"
else
  printf '当前仅允许本机或 SSH 隧道访问 http://127.0.0.1:%s/\n' "${port:-4317}"
fi
printf '%s\n' "在服务器的私密终端运行 grep '^SUNWARD_PASSWORD=' .env 查看旧版个人空间绑定码。请独立备份 .env。"
