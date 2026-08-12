# 逐章 LLM 成长总结提取器
from typing import Optional
import json
from pathlib import Path

from ..infra.openai_client import llm_json, LlmError
from ..models import ChapterFact, ChapterEvent, ChapterCharacter, ChapterLocation, ChapterRelation
from .fact_validator import (
    validate_character_name, validate_location_name, validate_relation_type, normalize_event_type,
)

_PROMPTS_DIR = Path(__file__).parent / "prompts"


async def extract_chapter_fact(
    chapter_num: int,
    content: str,
    context: str = "",
    entity_dictionary: Optional[list[dict]] = None,
) -> tuple[ChapterFact, dict]:
    """提取一章的成长事实。返回 (ChapterFact, token_usage)。"""
    system = (_PROMPTS_DIR / "extraction_system.txt").read_text(encoding="utf-8")
    system = system.replace("{context}", context or "（无）")

    dict_str = ""
    if entity_dictionary:
        items = []
        for e in entity_dictionary[:60]:
            aliases = "".join(e.get("aliases") or [])
            suffix = f"（{aliases}）" if aliases else ""
            items.append(f"{e['name']}:{e.get('type')}{suffix}")
        dict_str = "\n".join(items)
    system = system.replace("{entity_dictionary}", dict_str or "（无）")

    user = (
        f"## 当前章节\n第 {chapter_num} 章\n\n"
        f"{content[:12000]}\n\n"
        "请提取本章的成长事实，输出 JSON。"
    )

    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]

    data = await llm_json(messages, temperature=0.1, max_tokens=4096, json_mode=True)

    # 字段归一（LLM 常见变体）
    if isinstance(data, dict) and "events" not in data and "characters" not in data:
        # 可能整体是 events 数组包在奇怪结构里
        pass

    fact = _build_fact(data, chapter_num)
    return fact, {"model": "deepseek-chat"}


def _build_fact(data: dict, chapter_num: int) -> ChapterFact:
    characters = []
    for c in data.get("characters", []) or []:
        name = validate_character_name(c.get("name") or "")
        if not name:
            continue
        aliases = [a for a in (c.get("new_aliases") or []) if validate_character_name(a)]
        characters.append(ChapterCharacter(name=name, new_aliases=aliases))

    events = []
    for e in data.get("events", []) or []:
        summary = str(e.get("summary") or "").strip()
        if not summary:
            continue
        participants = [p for p in (e.get("participants") or []) if validate_character_name(p)]
        if not participants and characters:
            participants = [characters[0].name]
        events.append(ChapterEvent(
            summary=summary[:60],
            type=normalize_event_type(e.get("type") or "日常"),
            location=e.get("location") or None,
            time=str(e.get("time") or "不详")[:20],
            participants=participants,
            key_turn=bool(e.get("key_turn")),
            growth_insight=(e.get("growth_insight") or None),
            importance=(e.get("importance") or "medium") if (e.get("importance") or "medium") in ("high", "medium", "low") else "medium",
        ))

    locations = []
    for l in data.get("locations", []) or []:
        name = validate_location_name(l.get("name") or "")
        if not name:
            continue
        locations.append(ChapterLocation(name=name, location_type=str(l.get("location_type") or "地点")[:10]))

    relationships = []
    for r in data.get("relationships", []) or []:
        a = validate_character_name(r.get("person_a") or "")
        b = validate_character_name(r.get("person_b") or "")
        if not a or not b or a == b:
            continue
        relationships.append(ChapterRelation(
            person_a=a, person_b=b,
            relation_type=validate_relation_type(r.get("relation_type") or ""),
            is_new=bool(r.get("is_new")),
            evidence=str(r.get("evidence") or "")[:40] or None,
        ))

    return ChapterFact(
        characters=characters,
        events=events,
        locations=locations,
        relationships=relationships,
        key_quote=str(data.get("key_quote") or "")[:200] or None,
    )
