# 人物成长聚合：读取侧即时聚合 chapter_facts → PersonProfile
import json

from ..db.fact_store import all_facts
from ..db.sqlite_db import get_connection, fetch_one
from ..models import PersonProfile, Experience, PersonRelation


async def build_all_profiles(doc_id: str) -> dict[str, PersonProfile]:
    """聚合所有人物的档案。返回 {canonical_name: PersonProfile}。"""
    facts = await all_facts(doc_id)
    profiles: dict[str, PersonProfile] = {}
    alias_map: dict[str, str] = {}  # alias -> canonical

    # 第一遍：建立人物与别名
    for item in facts:
        fact = item["fact"]
        for ch in fact.characters:
            canonical = ch.name
            if canonical not in profiles:
                profiles[canonical] = PersonProfile(name=canonical)
            for a in ch.new_aliases:
                if a != canonical and a not in alias_map:
                    alias_map[a] = canonical
                    if a not in profiles[canonical].aliases:
                        profiles[canonical].aliases.append(a)

    def resolve(name: str) -> str:
        return alias_map.get(name, name)

    # 第二遍：填充经历/关系/出现章
    for item in facts:
        fact = item["fact"]
        chapter = item["chapter_num"]
        for e in fact.events:
            for p in e.participants:
                canonical = resolve(p)
                if canonical not in profiles:
                    continue
                profiles[canonical].experiences.append(Experience(
                    chapter=chapter,
                    summary=e.summary,
                    type=e.type,
                    location=e.location,
                    time=e.time,
                    key_turn=e.key_turn,
                    growth_insight=e.growth_insight,
                    importance=e.importance,
                ))
        # 出现章节（以 characters 或事件参与为准）
        for ch in fact.characters:
            canonical = resolve(ch.name)
            if canonical in profiles and chapter not in profiles[canonical].appearances:
                profiles[canonical].appearances.append(chapter)
        for e in fact.events:
            for p in e.participants:
                canonical = resolve(p)
                if canonical in profiles and chapter not in profiles[canonical].appearances:
                    profiles[canonical].appearances.append(chapter)
        for r in fact.relationships:
            a, b = resolve(r.person_a), resolve(r.person_b)
            for canonical in (a, b):
                if canonical in profiles:
                    other = b if canonical == a else a
                    existing = next((x for x in profiles[canonical].relations if x.other_person == other), None)
                    if existing:
                        existing.relation_type = r.relation_type
                        existing.first_chapter = min(existing.first_chapter, chapter)
                    else:
                        profiles[canonical].relations.append(PersonRelation(
                            other_person=other, relation_type=r.relation_type, first_chapter=chapter
                        ))

    # 排序 + 统计
    for p in profiles.values():
        p.experiences.sort(key=lambda x: x.chapter)
        p.appearances.sort()
        p.stats = {
            "appearance_chapters": len(p.appearances),
            "experience_count": len(p.experiences),
            "key_turn_count": sum(1 for e in p.experiences if e.key_turn),
            "location_count": len({e.location for e in p.experiences if e.location}),
            "location_list": sorted({e.location for e in p.experiences if e.location}),
        }

    return profiles


async def list_persons(doc_id: str) -> list[dict]:
    profiles = await build_all_profiles(doc_id)
    # 加载亮点数量 + 成长总评
    db = await get_connection()
    highlight_counts: dict[str, int] = {}
    summaries: dict[str, str] = {}
    try:
        rows = await db.execute_fetchall(
            "SELECT person, highlights_json FROM growth_highlights WHERE document_id=?", (doc_id,)
        )
        for r in rows:
            try:
                highlight_counts[r["person"]] = len(json.loads(r["highlights_json"]))
            except Exception:
                highlight_counts[r["person"]] = 0
        srows = await db.execute_fetchall(
            "SELECT person, summary FROM person_summaries WHERE document_id=?", (doc_id,)
        )
        for r in srows:
            summaries[r["person"]] = r["summary"]
    finally:
        await db.close()

    out = []
    for name, p in profiles.items():
        out.append({
            "name": name,
            "aliases": p.aliases,
            "appearances": p.appearances,
            "experience_count": p.stats.get("experience_count", 0),
            "highlight_count": highlight_counts.get(name, 0),
            "growth_summary": summaries.get(name),
            "first_chapter": p.appearances[0] if p.appearances else 0,
        })
    out.sort(key=lambda x: (-x["experience_count"], x["name"]))
    return out


async def get_profile(doc_id: str, name: str) -> PersonProfile:
    profiles = await build_all_profiles(doc_id)
    # 别名匹配
    for p in profiles.values():
        if p.name == name or name in p.aliases:
            target = p
            break
    else:
        target = profiles.get(name)
        if not target:
            target = PersonProfile(name=name)
    # 附上亮点 + 成长总评
    db = await get_connection()
    try:
        row = await fetch_one(db,
            "SELECT highlights_json FROM growth_highlights WHERE document_id=? AND person=?",
            (doc_id, target.name),
        )
        if row:
            from ..models import Highlight
            target.highlights = [Highlight.model_validate(h) for h in json.loads(row["highlights_json"])]
        srow = await fetch_one(db,
            "SELECT summary FROM person_summaries WHERE document_id=? AND person=?",
            (doc_id, target.name),
        )
        if srow:
            target.growth_summary = srow["summary"]
    finally:
        await db.close()
    return target
