# chapter_facts 读写 + 每章实体查询（读取侧即时聚合）
from typing import Optional
import json

from .sqlite_db import get_connection, fetch_one
from ..models import parse_chapter_fact


async def save_chapter_fact(doc_id: str, chapter_id: int, fact_json: str, meta: Optional[dict] = None):
    meta = meta or {}
    db = await get_connection()
    try:
        await db.execute(
            """INSERT INTO chapter_facts(document_id,chapter_id,fact_json,llm_model,input_tokens,output_tokens)
               VALUES(?,?,?,?,?,?)
               ON CONFLICT(document_id,chapter_id) DO UPDATE SET
                 fact_json=excluded.fact_json, llm_model=excluded.llm_model,
                 input_tokens=excluded.input_tokens, output_tokens=excluded.output_tokens,
                 extracted_at=datetime('now')""",
            (doc_id, chapter_id, fact_json, meta.get("model"), meta.get("input_tokens", 0), meta.get("output_tokens", 0)),
        )
        await db.commit()
    finally:
        await db.close()


async def all_facts(doc_id: str) -> list[dict]:
    """返回 [{chapter_num, fact: ChapterFact}]，按章排序。"""
    db = await get_connection()
    try:
        rows = await db.execute_fetchall(
            """SELECT cf.chapter_id, cf.fact_json, c.chapter_num
               FROM chapter_facts cf JOIN chapters c ON c.id=cf.chapter_id
               WHERE cf.document_id=? AND c.is_excluded=0
               ORDER BY c.chapter_num""",
            (doc_id,),
        )
        out = []
        for r in rows:
            try:
                fact = parse_chapter_fact(r["fact_json"])
            except Exception:
                continue
            out.append({"chapter_num": r["chapter_num"], "fact": fact})
        return out
    finally:
        await db.close()


async def chapter_entities(doc_id: str, chapter_num: int) -> list[dict]:
    """某章的实体（人物/地点/组织），供阅读页高亮。"""
    db = await get_connection()
    try:
        row = await fetch_one(db, 
            """SELECT cf.fact_json FROM chapter_facts cf
               JOIN chapters c ON c.id=cf.chapter_id
               WHERE cf.document_id=? AND c.chapter_num=?""",
            (doc_id, chapter_num),
        )
        if not row:
            return []
        fact = parse_chapter_fact(row["fact_json"])
        out = []
        for ch in fact.characters:
            out.append({"name": ch.name, "type": "person"})
        for loc in fact.locations:
            out.append({"name": loc.name, "type": "location"})
        # 去重
        seen = set()
        dedup = []
        for e in out:
            if e["name"] not in seen:
                seen.add(e["name"])
                dedup.append(e)
        return dedup
    finally:
        await db.close()


async def entity_dictionary(doc_id: str) -> list[dict]:
    db = await get_connection()
    try:
        rows = await db.execute_fetchall(
            "SELECT name,entity_type,aliases FROM entity_dictionary WHERE document_id=?",
            (doc_id,),
        )
        return [{"name": r["name"], "type": r["entity_type"], "aliases": json.loads(r["aliases"] or "[]")} for r in rows]
    finally:
        await db.close()
