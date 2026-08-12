#!/usr/bin/env bash
# 同时启动后端(8010)与前端(5173)。后端用系统 python3（依赖已装到本机 Python）。
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
trap 'kill 0' EXIT

echo "==> 启动后端 http://localhost:8010"
(cd "$ROOT/backend" && GROWTH_READER_DATA="$HOME/.growth-reader" python3 -m uvicorn src.main:app --port 8010 --reload) &

echo "==> 启动前端 http://localhost:5173"
(cd "$ROOT/frontend" && npm run dev) &

wait
