# 分析任务 + 成长亮点 API
from fastapi import APIRouter, HTTPException

from ...services import analysis_service

router = APIRouter(prefix="/api", tags=["analysis"])


@router.post("/documents/{doc_id}/analyze")
async def analyze(doc_id: str, payload: dict = None):
    payload = payload or {}
    try:
        task = await analysis_service.start_analysis(
            doc_id,
            chapter_start=int(payload.get("chapter_start") or 0),
            chapter_end=int(payload.get("chapter_end") or 0),
            force=bool(payload.get("force")),
        )
    except ValueError as e:
        raise HTTPException(400, str(e))
    return task


@router.get("/documents/{doc_id}/analyze/estimate")
async def estimate(doc_id: str):
    try:
        return await analysis_service.estimate(doc_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/documents/{doc_id}/analyze/retry-failed")
async def retry_failed(doc_id: str):
    try:
        return await analysis_service.retry_failed(doc_id)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/analysis/{task_id}")
async def task_detail(task_id: str):
    task = await analysis_service.get_task(task_id)
    if not task:
        raise HTTPException(404, "任务不存在")
    return task


@router.patch("/analysis/{task_id}")
async def control(task_id: str, payload: dict):
    try:
        task = await analysis_service.control_task(task_id, str(payload.get("action") or ""))
    except ValueError as e:
        raise HTTPException(400, str(e))
    return task


@router.post("/documents/{doc_id}/analyze/highlights")
async def run_highlights(doc_id: str, min_experiences: int = 10):
    """启动成长亮点识别（异步后台任务）。"""
    try:
        return await analysis_service.run_highlights_async(doc_id, min_experiences=min_experiences)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/documents/{doc_id}/analyze/highlights/status")
async def highlights_status(doc_id: str):
    task = analysis_service.get_highlight_task(doc_id)
    if not task:
        return {"status": "idle", "total": 0, "done": 0, "current_person": None, "highlights": 0}
    return {
        "status": task["status"], "total": task["total"], "done": task["done"],
        "current_person": task["current_person"], "highlights": task["highlights"],
    }
