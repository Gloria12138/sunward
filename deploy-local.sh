#!/usr/bin/env bash
if [ -z "${BASH_VERSION:-}" ]; then exec bash "$0" "$@"; fi
set -euo pipefail
cd "$(dirname "$0")"
case "$*" in
  -h|--help) echo '用法：bash deploy-local.sh [--skip-build]，按 Ctrl+C 停止前台服务。'; exit 0 ;;
  ''|--skip-build) ;;
  *) echo '可用参数为 --skip-build 或 --help。' >&2; exit 2 ;;
esac

# Finder and non-interactive shells may not include Homebrew or the desktop runtime.
runtime="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$runtime/node/bin:$runtime/bin/fallback"
for node in "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node "$runtime/node/bin/node" /Applications/ChatGPT.app/Contents/Resources/node; do
  if [[ -x "$node" ]] && "$node" -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>22 || major===22 && minor>=18 ? 0 : 1)' 2>/dev/null; then
    export PATH="$(dirname "$node"):$PATH"
    exec "$node" scripts/start.mjs --local "$@"
  fi
done
echo '免 Docker 启动需要 Node.js 22.18 以上版本，建议安装 Node.js 24 和 pnpm 11。详见 README.md。' >&2
exit 1
