# 旅程轨迹数据：从 experiences 提取 {location, chapter, time} 序列
from typing import Optional
from ..db.fact_store import all_facts


async def get_journey_data(doc_id: str, person: Optional[str] = None, chapter_start: int = 0, chapter_end: int = 0) -> dict:
    facts = await all_facts(doc_id)
    persons: set[str] = set()
    for item in facts:
        for ch in item["fact"].characters:
            persons.add(ch.name)

    # 收集 (person, location, chapter, time, experience) 按章序
    raw: list[dict] = []
    for item in facts:
        chapter = item["chapter_num"]
        if chapter_start and chapter < chapter_start:
            continue
        if chapter_end and chapter > chapter_end:
            continue
        for e in item["fact"].events:
            if not e.location:
                continue
            for p in e.participants:
                if person and p != person:
                    continue
                raw.append({
                    "person": p, "location": e.location, "chapter": chapter,
                    "time": e.time, "experience": e.summary,
                })

    raw.sort(key=lambda x: x["chapter"])

    # 按人物聚合成轨迹点，统计停留章数
    points: list[dict] = []
    for item in raw:
        if person and item["person"] != person:
            continue
        last = points[-1] if points else None
        if last and last["person"] == item["person"] and last["location"] == item["location"]:
            last["stay_chapters"] += 1
            last["chapter"] = item["chapter"]
        else:
            points.append({
                "person": item["person"],
                "location": item["location"],
                "chapter": item["chapter"],
                "time": item["time"],
                "experience": item["experience"],
                "stay_chapters": 1,
            })

    return {
        "points": [p for p in points if not person or p["person"] == person],
        "persons": sorted(persons),
    }
