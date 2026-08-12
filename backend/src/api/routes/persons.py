# 人物成长 API
from fastapi import APIRouter, HTTPException

from ...services.person_service import list_persons, get_profile

router = APIRouter(prefix="/api", tags=["persons"])


@router.get("/documents/{doc_id}/persons")
async def persons(doc_id: str):
    return await list_persons(doc_id)


@router.get("/documents/{doc_id}/persons/{name}")
async def person_detail(doc_id: str, name: str):
    profile = await get_profile(doc_id, name)
    if not profile.experiences and not profile.highlights and not profile.appearances:
        raise HTTPException(404, "人物不存在或未分析")
    return profile.model_dump()
