# 成长时间线 API
from typing import Optional
from fastapi import APIRouter

from ...services.timeline_service import get_timeline_data

router = APIRouter(prefix="/api", tags=["timeline"])


@router.get("/documents/{doc_id}/timeline")
async def timeline(doc_id: str, person: Optional[str] = None, chapter_start: int = 0, chapter_end: int = 0):
    return await get_timeline_data(doc_id, person=person, chapter_start=chapter_start, chapter_end=chapter_end)
