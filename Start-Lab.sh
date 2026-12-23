#!/usr/bin/env bash
set -eu
cd -- "$(dirname -- "$0")"
node=./runtime/bin/node
if [[ ! -x "$node" ]]; then
 node="$(command -v node)" || { echo "Install Node.js 24 first." >&2; exit 1; }
fi
exec "$node" lab.js "$@"
