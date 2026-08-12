# 分析任务编排：逐章 LLM 成长总结（进度 + ETA + 暂停/恢复/取消 + 失败重试 + 亮点异步）
from typing import Optional
import asyncio
import time
import uuid

from ..db.sqlite_db import get_connection, fetch_one
from ..db.document_store import get_chapter, update_chapter_status
from ..db.fact_store import save_chapter_fact
from ..extraction.chapter_fact_extractor import extract_chapter_fact
from ..extraction.context_summary_builder import build_context

_tasks: dict[str, dict] = {}


def _get_task(task_id: str) -> Optional[dict]:
    return _tasks.get(task_id)


async def _load_prior_facts(doc_id: str, up_to_chapter: int) -> list[dict]:
    from ..db.fact_store import all_facts
    facts = await all_facts(doc_id)
    return [f for f in facts if f["chapter_num"] < up_to_chapter]


async def _process_one(doc_id: str, chapter_num: int) -> None:
    chapter = await get_chapter(doc_id, chapter_num)
    if not chapter:
        return
    prior = await _load_prior_facts(doc_id, chapter_num)
    context = build_context(prior)
    fact, meta = await extract_chapter_fact(
        chapter_num, chapter["content"], context=context,
        entity_dictionary=None,
    )
    await save_chapter_fact(doc_id, chapter["id"], fact.model_dump_json(), meta)
    await update_chapter_status(doc_id, chapter_num, "success")


async def _run(doc_id: str, task: dict, chapter_nums: list[int], retry_failed: bool = False):
    task["status"] = "running"
    task["stage"] = "extract"
    task["total_chapters"] = len(chapter_nums)
    timings: list[float] = []
    for i, chapter_num in enumerate(chapter_nums):
        if task.get("cancelled"):
            task["status"] = "cancelled"
            return
        while task.get("paused"):
            await asyncio.sleep(0.5)
            if task.get("cancelled"):
                task["status"] = "cancelled"
                return

        # 重试模式：只处理失败/未分析的章
        if retry_failed:
            ch = await get_chapter(doc_id, chapter_num)
            if ch and ch["analysis_status"] == "success":
                continue

        task["current_chapter"] = chapter_num
        task["progress"] = i / max(len(chapter_nums), 1)
        start = time.monotonic()
        try:
            await _process_one(doc_id, chapter_num)
        except Exception as e:
            await update_chapter_status(doc_id, chapter_num, "failed", str(e)[:200], type(e).__name__)
        finally:
            elapsed = time.monotonic() - start
            timings.append(elapsed)
            # 滚动均值 → ETA（秒）
            avg = sum(timings) / len(timings)
            remaining = len(chapter_nums) - i - 1
            task["eta_seconds"] = round(avg * max(remaining, 0))
            task["done"] = i + 1

    task["status"] = "completed"
    task["progress"] = 1
    task["eta_seconds"] = 0


async def start_analysis(doc_id: str, chapter_start: int = 0, chapter_end: int = 0, force: bool = False) -> dict:
    chapter_nums = await _collect_chapters(doc_id, chapter_start, chapter_end)
    if not chapter_nums:
        raise ValueError("没有可分析的章节，请先确认切片")

    task_id = uuid.uuid4().hex[:12]
    task = {
        "id": task_id, "document_id": doc_id, "status": "pending",
        "chapter_start": chapter_start, "chapter_end": chapter_end,
        "current_chapter": None, "progress": 0, "total_chapters": len(chapter_nums),
        "stage": "pending", "paused": False, "cancelled": False, "done": 0, "eta_seconds": None,
    }
    _tasks[task_id] = task
    asyncio.create_task(_run(doc_id, task, chapter_nums))
    return _public_task(task)


async def retry_failed(doc_id: str) -> dict:
    """重试所有失败/未分析的章节。"""
    db = await get_connection()
    try:
        rows = await db.execute_fetchall(
            "SELECT chapter_num FROM chapters WHERE document_id=? AND analysis_status != 'success' AND is_excluded=0 ORDER BY chapter_num",
            (doc_id,),
        )
        chapter_nums = [r["chapter_num"] for r in rows]
    finally:
        await db.close()
    if not chapter_nums:
        raise ValueError("没有需要重试的章节")

    task_id = uuid.uuid4().hex[:12]
    task = {
        "id": task_id, "document_id": doc_id, "status": "pending",
        "chapter_start": 0, "chapter_end": 0,
        "current_chapter": None, "progress": 0, "total_chapters": len(chapter_nums),
        "stage": "retry", "paused": False, "cancelled": False, "done": 0, "eta_seconds": None,
    }
    _tasks[task_id] = task
    asyncio.create_task(_run(doc_id, task, chapter_nums, retry_failed=True))
    return _public_task(task)


async def _collect_chapters(doc_id: str, chapter_start: int = 0, chapter_end: int = 0) -> list[int]:
    db = await get_connection()
    try:
        if chapter_end <= 0:
            row = await fetch_one(db,
                "SELECT COALESCE(MAX(chapter_num),0) FROM chapters WHERE document_id=?", (doc_id,)
            )
            chapter_end = row[0] if row else 0
        rows = await db.execute_fetchall(
            "SELECT chapter_num FROM chapters WHERE document_id=? AND chapter_num BETWEEN ? AND ? AND is_excluded=0 ORDER BY chapter_num",
            (doc_id, chapter_start if chapter_start > 0 else 1, chapter_end),
        )
        return [r["chapter_num"] for r in rows]
    finally:
        await db.close()


async def estimate(doc_id: str) -> dict:
    """成本预估：按章数 × 平均输入/输出 token 估算。"""
    chapter_nums = await _collect_chapters(doc_id)
    db = await get_connection()
    try:
        # 已有事实的平均 token
        row = await fetch_one(db,
            """SELECT AVG(input_tokens) ai, AVG(output_tokens) ao, COUNT(*) c
               FROM chapter_facts WHERE document_id=?""",
            (doc_id,),
        )
    finally:
        await db.close()
    done = (row["c"] or 0) if row else 0
    remaining = max(len(chapter_nums) - done, 0)
    avg_in = row["ai"] or 1800
    avg_out = row["ao"] or 900
    total_in = avg_in * remaining
    total_out = avg_out * remaining
    # DeepSeek 参考价：输入 ¥0.5/M token，输出 ¥2/M（缓存忽略）
    cost = (total_in / 1e6) * 0.5 + (total_out / 1e6) * 2
    return {
        "total_chapters": len(chapter_nums),
        "done": done,
        "remaining": remaining,
        "estimated_input_tokens": round(total_in),
        "estimated_output_tokens": round(total_out),
        "estimated_cost_cny": round(cost, 3),
    }


def _public_task(task: dict) -> dict:
    return {
        "id": task["id"], "document_id": task["document_id"], "status": task["status"],
        "chapter_start": task["chapter_start"], "chapter_end": task["chapter_end"],
        "current_chapter": task["current_chapter"], "total_chapters": task["total_chapters"],
        "stage": task["stage"], "progress": round(task["progress"], 3),
        "done": task.get("done", 0), "eta_seconds": task.get("eta_seconds"),
    }


async def get_task(task_id: str) -> Optional[dict]:
    task = _get_task(task_id)
    return _public_task(task) if task else None


async def get_latest_task(doc_id: str) -> Optional[dict]:
    candidates = [t for t in _tasks.values() if t["document_id"] == doc_id]
    if not candidates:
        return None
    latest = max(candidates, key=lambda t: t["id"])
    return _public_task(latest)


async def control_task(task_id: str, action: str) -> dict:
    task = _get_task(task_id)
    if not task:
        raise ValueError("任务不存在")
    if action == "pause":
        task["paused"] = True
        task["status"] = "paused"
    elif action == "resume":
        task["paused"] = False
        task["status"] = "running"
    elif action == "cancel":
        task["cancelled"] = True
    return _public_task(task)


# ===== 成长亮点异步任务 =====
_highlight_tasks: dict[str, dict] = {}


def get_highlight_task(doc_id: str) -> Optional[dict]:
    return _highlight_tasks.get(doc_id)


async def run_highlights_async(doc_id: str, min_experiences: int = 10) -> dict:
    """后台运行亮点识别，立即返回任务状态。"""
    from .person_service import build_all_profiles
    from ..extraction.growth_highlighter import detect_highlights

    profiles = await build_all_profiles(doc_id)
    candidates = {n: p for n, p in profiles.items() if len(p.experiences) >= min_experiences}
    if not candidates:
        raise ValueError("没有足够经历的人物可生成亮点")

    task = {
        "status": "running", "total": len(candidates), "done": 0,
        "current_person": None, "highlights": 0,
    }
    _highlight_tasks[doc_id] = task

    async def worker():
        from ..extraction.growth_highlighter import detect_summary
        db = await get_connection()
        try:
            import json
            for name, p in candidates.items():
                if task.get("cancelled"):
                    task["status"] = "cancelled"
                    break
                task["current_person"] = name
                experiences = [
                    {"chapter": e.chapter, "summary": e.summary, "type": e.type,
                     "location": e.location, "time": e.time, "growth_insight": e.growth_insight}
                    for e in p.experiences
                ]
                try:
                    hs = await detect_highlights(name, experiences)
                    hl_json = json.dumps([h.model_dump() for h in hs], ensure_ascii=False)
                    await db.execute(
                        """INSERT INTO growth_highlights(document_id, person, highlights_json)
                           VALUES(?,?,?) ON CONFLICT(document_id, person)
                           DO UPDATE SET highlights_json=excluded.highlights_json""",
                        (doc_id, name, hl_json),
                    )
                    task["highlights"] += len(hs)
                    # 成长总评
                    summary = await detect_summary(name, experiences)
                    if summary:
                        await db.execute(
                            """INSERT INTO person_summaries(document_id, person, summary)
                               VALUES(?,?,?) ON CONFLICT(document_id, person)
                               DO UPDATE SET summary=excluded.summary""",
                            (doc_id, name, summary),
                        )
                except Exception:
                    pass
                task["done"] += 1
            await db.execute("UPDATE documents SET highlight_status='completed' WHERE id=?", (doc_id,))
            await db.commit()
            task["status"] = "completed"
        except Exception as e:
            task["status"] = "failed"
            task["error"] = str(e)[:200]
        finally:
            await db.close()

    asyncio.create_task(worker())
    return {
        "status": task["status"], "total": task["total"], "done": task["done"],
        "current_person": task["current_person"], "highlights": task["highlights"],
    }
