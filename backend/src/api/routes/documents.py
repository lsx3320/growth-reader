# 文档与切片 API
import shutil

from fastapi import APIRouter, UploadFile, File, HTTPException

from ...services import document_service
from ...db.document_store import list_documents, delete_document, get_document, list_chapters, get_chapter

router = APIRouter(prefix="/api", tags=["documents"])


@router.get("/documents")
async def get_documents():
    return await list_documents()


@router.post("/documents/upload")
async def upload(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > 50 * 1024 * 1024:
        raise HTTPException(413, "文件过大（≤50MB）")

    if file.filename.lower().endswith(".pdf"):
        # PDF → 优先 pymupdf4llm 提取文本层；扫描件无文本层时提示 MinerU
        from ...utils.pdf_converter import pdf_to_markdown, NoTextLayerError
        try:
            text = pdf_to_markdown(raw, file.filename)
        except NoTextLayerError as e:
            # 尝试 MinerU（若已安装）处理扫描件
            if shutil.which("mineru"):
                from ...utils.mineru_pdf import convert_pdf_to_markdown
                md_path = await convert_pdf_to_markdown(raw, file.filename)
                text = md_path.read_text(encoding="utf-8", errors="ignore")
            else:
                raise HTTPException(422, str(e))
        except RuntimeError as e:
            raise HTTPException(422, str(e))
        file_type = "md"
        from ...utils.text_processor import normalize_text
        text = normalize_text(text)
        # 构造临时 doc
        import uuid, hashlib
        doc_id = uuid.uuid4().hex[:12]
        from ...utils.chapter_splitter import split_chapters
        split = split_chapters(text, mode="auto")
        doc = {
            "id": doc_id, "title": file.filename.rsplit(".", 1)[0][:80], "author": "",
            "file_type": "pdf", "file_hash": hashlib.md5(raw).hexdigest(),
            "source_text": text, "split_mode": split["matched_mode"],
            "total_chapters": len(split["chapters"]), "total_words": len(text),
        }
        from ...db.document_store import insert_document
        await insert_document(doc)
        return {"document": doc, "split": split}

    try:
        result = await document_service.create_from_upload(file.filename, raw)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return result


@router.get("/documents/{doc_id}/raw-text")
async def raw_text(doc_id: str):
    doc = await get_document(doc_id)
    if not doc:
        raise HTTPException(404, "文档不存在")
    return {"text": doc["source_text"]}


@router.delete("/documents/{doc_id}")
async def remove_document(doc_id: str):
    await delete_document(doc_id)
    return {"ok": True}


@router.post("/documents/{doc_id}/re-slice")
async def reslice(doc_id: str, payload: dict):
    mode = str(payload.get("mode") or "auto")
    custom_regex = payload.get("custom_regex") or None
    points = payload.get("points") or None
    try:
        split = await document_service.preview_reslice(doc_id, mode=mode, custom_regex=custom_regex, points=points)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return split


@router.post("/documents/{doc_id}/infer-pattern")
async def infer_pattern(doc_id: str, payload: dict):
    titles = payload.get("titles") or []
    try:
        return await document_service.infer_pattern(doc_id, titles)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/documents/{doc_id}/confirm")
async def confirm(doc_id: str, payload: dict = None):
    payload = payload or {}
    chapters = payload.get("chapters") or []
    try:
        result = await document_service.confirm_split(doc_id, chapters)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return result


@router.get("/documents/{doc_id}/chapters")
async def chapters(doc_id: str):
    return await list_chapters(doc_id)


@router.get("/documents/{doc_id}/chapters/{chapter_num}")
async def chapter_detail(doc_id: str, chapter_num: int):
    ch = await get_chapter(doc_id, chapter_num)
    if not ch:
        raise HTTPException(404, "章节不存在")
    doc = await get_document(doc_id)
    # 该章实体：暂用词典（预扫描后填充），分析后每章实体可从 fact 提取
    entities = []
    if doc:
        from ...db import fact_store
        entities = await fact_store.chapter_entities(doc_id, chapter_num)
    return {"chapter": {k: ch[k] for k in ("chapter_num", "title", "content", "word_count")}, "entities": entities}
