#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
umask 077
unset COMPOSE_FILE COMPOSE_PROJECT_NAME
[[ -f .env ]] || { echo '找不到部署配置 .env' >&2; exit 1; }
mkdir -p backups
chmod 700 backups
file="backups/sunward-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
trap 'rm -f "$file.partial"' EXIT
docker compose exec -T database pg_dump -U sunward -d sunward --no-owner --no-acl --format=custom --exclude-table-data=public.sw_sessions --exclude-table-data=public.sw_ai_settings > "$file.partial"
docker compose exec -T database pg_restore --list < "$file.partial" >/dev/null
mv "$file.partial" "$file"
echo "已备份 $file（UTC 时间）。请将备份与 .env 分开加密保存。"
