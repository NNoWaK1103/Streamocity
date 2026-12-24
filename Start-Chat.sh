#!/usr/bin/env bash
set -eu
cd -- "$(dirname -- "$0")"
node=./runtime/bin/node
if [[ -f "$node" ]]; then chmod u+x "$node"; else node="$(command -v node || true)"; fi
if [[ -z "$node" ]] || ! "$node" -e "require('node:sqlite')" 2>/dev/null; then echo "Install Node.js 24 to host OpenStream Chat." >&2; exit 1; fi
url="http://127.0.0.1:${PORT:-4790}/"
echo "OpenStream Chat · Leave this terminal open. Press Ctrl+C to stop."
echo "Messages and files are stored in ${DATA:-chat-data}."
if [[ -z "${ORIGIN:-}" && -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then (sleep 1; xdg-open "$url") >/dev/null 2>&1 & fi
exec "$node" chat/host.cjs
