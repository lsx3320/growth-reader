#!/usr/bin/env bash
# 导入示例传记并自动切片 → 打印文档 ID
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${GROWTH_READER_BASE:-http://localhost:8010}"

DOC_ID=$(curl -s -X POST "$BASE/api/documents/upload" \
  -F "file=@$ROOT/backend/sample_documents/示例人物传记.md" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['document']['id'])")

curl -s -X POST "$BASE/api/documents/$DOC_ID/confirm" > /dev/null
echo "文档 ID: $DOC_ID"
echo "切片页: http://localhost:5173/documents/$DOC_ID/slice"
echo "分析页: http://localhost:5173/documents/$DOC_ID/analysis"
