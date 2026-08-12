#!/usr/bin/env python3
"""端到端冒烟：上传样例 → 切片 → 确认 → 分析 → 亮点 → 时间线/旅程。
用法：GROWTH_READER_BASE=http://localhost:8010 .venv/bin/python scripts/verify_pipeline.py [--skip-llm]
"""
import argparse
import json
import os
import sys
import time
import urllib.request

BASE = os.environ.get("GROWTH_READER_BASE", "http://localhost:8010")


def post(path, data=None, raw=None, content_type="application/json"):
    url = BASE + path
    req = urllib.request.Request(url, method="POST")
    if raw is not None:
        body = raw
        req.add_header("Content-Type", content_type)
    else:
        body = json.dumps(data or {}).encode()
        req.add_header("Content-Type", content_type)
    with urllib.request.urlopen(req, body) as r:
        return json.loads(r.read().decode())


def get(path):
    with urllib.request.urlopen(BASE + path) as r:
        return json.loads(r.read().decode())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-llm", action="store_true", help="跳过耗时的 LLM 分析")
    args = parser.parse_args()

    sample = os.path.join(os.path.dirname(__file__), "..", "backend", "sample_documents", "示例人物传记.md")
    raw = open(sample, "rb").read()

    # 1) 上传 + 切片
    import uuid
    import urllib.parse
    boundary = "----growth" + uuid.uuid4().hex[:8]
    parts = []
    for field, filename, ctype, content in [
        ("file", "示例人物传记.md", "text/markdown", raw),
    ]:
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{filename}\"\r\nContent-Type: {ctype}\r\n\r\n".encode() + content + b"\r\n")
    body = b"".join(parts) + f"--{boundary}--\r\n".encode()
    url = BASE + "/api/documents/upload"
    req = urllib.request.Request(url, method="POST", data=body)
    req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    with urllib.request.urlopen(req) as r:
        up = json.loads(r.read().decode())
    doc_id = up["document"]["id"]
    n_chapters = len(up["split"]["chapters"])
    print(f"[1] 上传+切片 ✓ document={doc_id} 章数={n_chapters} mode={up['split']['matched_mode']}")
    assert n_chapters >= 1

    # 2) 确认切片
    post(f"/api/documents/{doc_id}/confirm")
    chs = get(f"/api/documents/{doc_id}/chapters")
    print(f"[2] 确认切片 ✓ 落库 {len(chs)} 章")
    assert len(chs) == n_chapters

    if args.skip_llm:
        print("[跳过 LLM 分析]")
        return

    # 3) 分析（跑全部章）
    task = post(f"/api/documents/{doc_id}/analyze", {"chapter_start": 1})
    print(f"[3] 分析启动 ✓ task={task['id']}，等待完成…")
    while True:
        t = get(f"/api/analysis/{task['id']}")
        if t["status"] in ("completed", "failed", "cancelled"):
            break
        time.sleep(2)
    print(f"[3] 分析完成 status={t['status']}")
    assert t["status"] == "completed"

    # 4) 亮点识别
    hl = post(f"/api/documents/{doc_id}/analyze/highlights")
    print(f"[4] 亮点识别 ✓ {hl['persons']} 个人物，共 {hl['highlights']} 个亮点")

    # 5) 人物 + 时间线 + 旅程
    persons = get(f"/api/documents/{doc_id}/persons")
    print(f"[5] 人物列表 ✓ {len(persons)} 人：{[p['name'] for p in persons[:5]]}")
    if persons:
        tl = get(f"/api/documents/{doc_id}/timeline?person={urllib.parse.quote(persons[0]['name'])}")
        print(f"[6] 时间线 ✓ 事件={len(tl['events'])} 亮点={len(tl['highlights'])}")
        jr = get(f"/api/documents/{doc_id}/journey?person={urllib.parse.quote(persons[0]['name'])}")
        print(f"[7] 旅程 ✓ 轨迹点={len(jr['points'])}")
        assert len(tl["events"]) > 0

    print("\n✅ 端到端验证通过")


if __name__ == "__main__":
    main()
