# 人物关系图 API
from typing import Optional
from fastapi import APIRouter

from ...services.relation_service import get_relation_graph

router = APIRouter(prefix="/api", tags=["relations"])


@router.get("/documents/{doc_id}/relations")
async def relations(doc_id: str, focus: Optional[str] = None, max_nodes: int = 40):
    return await get_relation_graph(doc_id, focus=focus, max_nodes=max_nodes)
