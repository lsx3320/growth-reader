# 成长亮点识别：LLM 逐人物 + 防幻觉硬校验
import json
from pathlib import Path

from ..infra.openai_client import llm_json, llm_chat
from ..models import Highlight

_PROMPTS_DIR = Path(__file__).parent / "prompts"


async def detect_summary(name: str, experiences: list[dict]) -> str:
    """生成人物成长总评（2-3 句）。"""
    if not experiences:
        return ""
    system = (_PROMPTS_DIR / "growth_summary_system.txt").read_text(encoding="utf-8")
    system = system.replace("{name}", name)
    system = system.replace(
        "{experiences_json}",
        json.dumps([{k: e.get(k) for k in ("chapter", "summary", "type", "time")} for e in experiences], ensure_ascii=False),
    )
    try:
        text = await llm_chat(
            [{"role": "system", "content": system}],
            temperature=0.3,
            max_tokens=200,
        )
        return str(text).strip().strip('"“”')[:120]
    except Exception:
        return ""


def _edit_distance(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    if len(b) == 0:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


async def detect_highlights(name: str, experiences: list[dict]) -> list[Highlight]:
    """输入人物经历列表（按章序），识别成长亮点。experiences 含 chapter/summary/type/location/time。"""
    if not experiences:
        return []

    system = (_PROMPTS_DIR / "highlight_system.txt").read_text(encoding="utf-8")
    system = system.replace("{name}", name)
    system = system.replace("{experiences_json}", json.dumps(experiences, ensure_ascii=False))

    data = await llm_json(
        [{"role": "system", "content": system}],
        temperature=0.2,
        max_tokens=4096,
        json_mode=True,
    )

    raw = data.get("highlights", []) if isinstance(data, dict) else data
    if not isinstance(raw, list):
        return []

    # 合法章节集合（防幻觉）
    valid_chapters = {int(e["chapter"]) for e in experiences}
    exp_summaries = [e["summary"] for e in experiences]

    out = []
    for h in raw:
        if not isinstance(h, dict):
            continue
        try:
            chapter = int(h.get("chapter"))
        except (TypeError, ValueError):
            continue
        # 硬校验 1：chapter 必须属于该人物出现章
        if chapter not in valid_chapters:
            continue
        summary = str(h.get("summary") or "").strip()
        if not summary:
            continue
        # 硬校验 2：summary 必须回指某条 experience（编辑距离）
        matched = any(_edit_distance(summary, s) <= max(len(s) // 3, 3) for s in exp_summaries)
        if not matched and not any(kw in summary for s in exp_summaries for kw in [s[:8]] if kw in summary):
            continue
        out.append(Highlight(
            title=str(h.get("title") or "")[:14] or "成长节点",
            type=str(h.get("type") or "阶段转变")[:10],
            chapter=chapter,
            time=str(h.get("time") or "不详")[:20],
            location=h.get("location") or None,
            phase=str(h.get("phase") or "")[:12] or None,
            summary=summary[:45],
            importance=(h.get("importance") or "medium") if (h.get("importance") or "medium") in ("high", "medium", "low") else "medium",
        ))

    # 去重 + 按章排序 + 上限 12
    seen = set()
    dedup = []
    for h in sorted(out, key=lambda x: (x.chapter, x.importance != "high")):
        key = (h.chapter, h.title)
        if key in seen:
            continue
        seen.add(key)
        dedup.append(h)
    return dedup[:12]
