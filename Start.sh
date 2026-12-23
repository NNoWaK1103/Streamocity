#!/usr/bin/env bash
set -eu
cd -- "$(dirname -- "$0")"
export HOST=127.0.0.1 PORT=4780
unset ORIGIN
url=http://127.0.0.1:4780/
echo "OpenStream · Leave this terminal open. Press Ctrl+C to stop."
echo "Open $url in Chrome or Chromium."
node=./runtime/bin/node
if [[ $(uname -m) != x86_64 ]]; then echo "This package requires Linux x86-64."; exit 1; fi
if [[ -f "$node" ]]; then
 chmod u+x "$node"
elif command -v node >/dev/null; then
 node="$(command -v node)"
else
 echo "Install Node.js 24 or use the Linux package with the bundled runtime." >&2
 exit 1
fi
if [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
 (
  sleep 1
  for browser in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge xdg-open; do
   if command -v "$browser" >/dev/null; then exec "$browser" "$url"; fi
  done
 ) >/dev/null 2>&1 &
fi
exec "$node" host.cjs
