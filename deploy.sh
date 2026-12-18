#!/usr/bin/env sh
# Keep the original CLI usable from sh, bash and zsh.
set -eu
cd "$(dirname "$0")"
case "${1:-}" in
  --local) shift; exec bash ./deploy-local.sh "$@" ;;
  --docker) shift; exec bash ./deploy-docker.sh "$@" ;;
  --domain|--private) exec bash ./deploy-docker.sh "$@" ;;
  -h|--help)
    echo '免 Docker：bash deploy-local.sh [--skip-build]  或  bash deploy.sh --local'
    echo 'Docker：bash deploy-docker.sh [--private | --domain 域名]  或  bash deploy.sh --docker'
    echo '省略参数时优先沿用已有部署。新目录如未安装 Docker，将使用本机模式。'
    exit 0 ;;
  '') ;;
  *) echo '无法识别参数。运行 bash deploy.sh --help 查看用法。' >&2; exit 2 ;;
esac

# Never create a second database just because Docker disappeared or was installed.
native=0
container=0
if [ -f .env.local ] || [ -n "${DATABASE_URL:-}" ] || [ -f "${SUNWARD_HOME:-.local}/postgres/PG_VERSION" ]; then
  native=1
fi
if [ -f .env ] && grep -Eq '^(COMPOSE_PROJECT_NAME|PG_SECRET|SUNWARD_DOMAIN|COMPOSE_FILE)=' .env; then
  container=1
fi
if [ "$container" = 1 ] && [ "$native" = 1 ]; then
  echo '检测到两套配置。请明确运行 bash deploy-local.sh 或 bash deploy-docker.sh，避免打开错误的数据库。' >&2
  exit 2
fi
if [ "$container" = 1 ] || { [ "$native" = 0 ] && command -v docker >/dev/null 2>&1; }; then
  echo '使用 Docker Compose 部署。'
  exec bash ./deploy-docker.sh
fi
echo '使用本机模式（无需 Docker）。'
exec bash ./deploy-local.sh
