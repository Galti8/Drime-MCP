#!/bin/sh
# Asks for the Drime token (invisible) and stores it in the system credential store.
set -e
cd "$(dirname "$0")/.."
command -v node >/dev/null || { echo "Node.js 22 or newer is needed: https://nodejs.org"; exit 1; }
[ -f dist/index.js ] || { npm ci && npm run build; }
exec node dist/index.js setup
