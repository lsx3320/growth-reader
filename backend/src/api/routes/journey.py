# 旅程轨迹 API
from typing import Optional
from fastapi import APIRouter

from ...services.journey_service import get_journey_data

router = APIRouter(prefix="/api", tags=["journey"])


@router.get("/documents/{doc_id}/journey")
async def journey(doc_id: str, person: Optional[str] = None, chapter_start: int = 0, chapter_end: int = 0):
    return await get_journey_data(doc_id, person=person, chapter_start=chapter_start, chapter_end=chapter_end)
