# 成长时间线数据：统一 _add() 事件构造器 → events + swimlanes + highlights
from typing import Optional
import json
import uuid

from ..db.fact_store import all_facts
from ..db.sqlite_db import get_connection
from ..models import TimelineEvent


async def get_timeline_data(doc_id: str, person: Optional[str] = None, chapter_start: int = 0, chapter_end: int = 0) -> dict:
    facts = await all_facts(doc_id)
    events: list[TimelineEvent] = []
    swimlanes: dict[str, list[str]] = {}
    seen_characters: set[str] = set()
    prev_relations: dict[tuple, str] = {}
    character_chapters: dict[str, set[int]] = {}

    # 先统计各人物出现章节（用于角色登场判定）
    for item in facts:
        for ch in item["fact"].characters:
            character_chapters.setdefault(ch.name, set()).add(item["chapter_num"])
        for e in item["fact"].events:
            for p in e.participants:
                character_chapters.setdefault(p, set()).add(item["chapter_num"])

    def add(chapter: int, summary: str, type_: str, importance: str, participants: list[str], location: Optional[str], key_turn: bool = False):
        eid = uuid.uuid4().hex[:8]
        ev = TimelineEvent(id=eid, chapter=chapter, summary=summary[:60], type=type_,
                           importance=importance, participants=participants, location=location, key_turn=key_turn)
        events.append(ev)
        for p in participants:
            swimlanes.setdefault(p, []).append(eid)

    for item in facts:
        chapter = item["chapter_num"]
        fact = item["fact"]
        if chapter_start and chapter < chapter_start:
            continue
        if chapter_end and chapter > chapter_end:
            continue

        # 1) 原始事件
        for e in fact.events:
            imp = "high" if e.key_turn else e.importance
            add(chapter, e.summary, e.type, imp, e.participants, e.location, key_turn=e.key_turn)

        # 2) 角色登场（出现 ≥2 章才发）
        for ch in fact.characters:
            if ch.name in seen_characters:
                continue
            if len(character_chapters.get(ch.name, set())) >= 2:
                seen_characters.add(ch.name)
                add(chapter, f"角色登场：{ch.name}", "角色登场", "medium", [ch.name], None)

        # 3) 关系变化
        for r in fact.relationships:
            key = tuple(sorted((r.person_a, r.person_b)))
            prev = prev_relations.get(key)
            if r.is_new and prev is None:
                add(chapter, f"{r.person_a} 与 {r.person_b} 建立{r.relation_type}关系", "关系变化",
                    "high" if r.relation_type in ("师徒", "结拜", "师徒关系") else "medium", [r.person_a, r.person_b], None)
            elif prev and prev != r.relation_type:
                add(chapter, f"{r.person_a} 与 {r.person_b} 关系变为：{r.relation_type}", "关系变化",
                    "high", [r.person_a, r.person_b], None)
            prev_relations[key] = r.relation_type

    events.sort(key=lambda x: x.chapter)

    # 亮点（选中人物或全部）
    highlights = await _load_highlights(doc_id, person)

    persons = sorted(set(character_chapters.keys()))
    return {
        "events": [e.model_dump() for e in events],
        "swimlanes": swimlanes,
        "highlights": highlights,  # 已是 dict 列表
        "persons": persons,
    }


async def _load_highlights(doc_id: str, person: Optional[str]) -> list:
    from ..models import Highlight
    db = await get_connection()
    try:
        if person:
            rows = await db.execute_fetchall(
                "SELECT person, highlights_json FROM growth_highlights WHERE document_id=? AND person=?",
                (doc_id, person),
            )
        else:
            rows = await db.execute_fetchall(
                "SELECT person, highlights_json FROM growth_highlights WHERE document_id=?", (doc_id,)
            )
        out = []
        for r in rows:
            try:
                for h in json.loads(r["highlights_json"]):
                    obj = Highlight.model_validate(h)
                    obj_dict = obj.model_dump()
                    obj_dict["person"] = r["person"]
                    out.append(obj_dict)
            except Exception:
                continue
        out.sort(key=lambda x: x["chapter"])
        return out
    finally:
        await db.close()
