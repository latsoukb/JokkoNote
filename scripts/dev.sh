#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/frontend"
[ -d node_modules ] || npm install --legacy-peer-deps
echo ""
echo "  JokkoNote prof → http://localhost:3001/"
echo ""
PORT=3001 \
CI=false \
npm start
