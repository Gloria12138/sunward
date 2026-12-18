#!/bin/zsh
set -eu
cd "$(dirname "$0")"
ROOT="$PWD"
URL="http://127.0.0.1:4317"
LABEL="local.sunward.personal.$UID"
umask 077
mkdir -p .local
function sunward_ready(){
 /usr/bin/curl -fsS --max-time 2 "$URL/api/health" 2>/dev/null | /usr/bin/grep -q '"api":true'
}
function sunward_open(){
 echo "向晴已在 $URL 运行。关闭网页后日常计划仍会生成。"
 if [[ "${SUNWARD_NO_OPEN:-}" != "1" ]]; then
   if [[ -s .local/owner-code ]] && /usr/bin/curl -fsS -H 'x-sunward: demo' "$URL/api/session" | /usr/bin/grep -q '"legacyAvailable":true'; then
     /usr/bin/open "$URL/#bind=$(cat .local/owner-code)"
   else
     /usr/bin/open "$URL"
   fi
 fi
}
if sunward_ready; then sunward_open; exit 0; fi
NODE=""
for p in "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" "/Applications/ChatGPT.app/Contents/Resources/node" "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node; do
 if [[ -x "$p" ]] && "$p" -e 'process.exit(+process.versions.node.split(".")[0]>=22?0:1)' >/dev/null 2>&1; then NODE="$p";break; fi
done
if [[ -z "$NODE" || ! -d node_modules || ! -f dist/index.html ]]; then echo "缺少运行环境，请按 README.md 完成安装和构建。";exit 1;fi
echo "正在启动向晴、数据库和日常调度…"
if ! /bin/launchctl list "$LABEL" >/dev/null 2>&1; then
 /bin/launchctl submit -l "$LABEL" -o "$ROOT/.local/sunward.log" -e "$ROOT/.local/sunward.log" -- "$NODE" "$ROOT/scripts/start.mjs"
fi
for i in {1..60};do
 if sunward_ready; then sunward_open;exit 0;fi
 sleep 0.5
done
echo "启动可能被阻止，请查看 $ROOT/.local/sunward.log。"
exit 1
