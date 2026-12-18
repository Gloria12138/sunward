#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
umask 077
unset COMPOSE_FILE COMPOSE_PROJECT_NAME
if [[ $# != 2 || "$1" != '--replace' || ! -s "$2" ]]; then
  echo '此操作将替换全部账号和个人空间的数据。请指定可信的向晴备份。' >&2
  echo '用法：bash scripts/restore.sh --replace backups/文件名.dump' >&2
  exit 1
fi
# Check the table of contents before stopping any service.
toc=$(docker compose exec -T database pg_restore --list <"$2")
for table in sw_spaces sw_tasks sw_goals sw_plans; do
  [[ "$toc" == *"TABLE DATA public $table "* ]] || { echo "缺少 $table 数据，已取消。" >&2; exit 1; }
done
docker compose stop web app
trap 'echo "操作未完成。请检查上一步输出，确认后运行 docker compose up -d --wait。" >&2' ERR
bash scripts/backup.sh
docker compose exec -T database pg_restore -U sunward -d sunward --clean --if-exists --no-owner --no-acl --single-transaction --exit-on-error <"$2"
docker compose up -d --wait --wait-timeout 180
echo '数据库已恢复。请重新登录，检查目标和计划。'
