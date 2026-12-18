#!/bin/zsh
set -eu
cd "$(dirname "$0")"
LABEL="local.sunward.personal.$UID"
if /bin/launchctl list "$LABEL" >/dev/null 2>&1; then
 /bin/launchctl remove "$LABEL"
 echo "向晴已停止。下次双击「启动向晴」即可继续。"
else
 echo "没有通过启动向晴运行的后台服务。"
fi
