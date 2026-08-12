# 文档导入编排：上传 → 提取文本 → 切片预览 → 确认落库
from typing import Optional
import hashlib
import re
import uuid

from ..db.document_store import insert_document, get_document, replace_chapters
from ..utils.text_processor import normalize_text
from ..utils.chapter_splitter import split_chapters


def _drop_title_chapter(split: dict, fallback_title: str) -> str:
    """首个纯标题章（<30字，如 Markdown H1 文档标题）作为文档标题，不进章节。返回标题。"""
    if split["chapters"] and split["chapters"][0]["word_count"] < 30:
        first = split["chapters"].pop(0)
        title = first["title"].lstrip("# 　").strip() or fallback_title
        for i, c in enumerate(split["chapters"]):
            c["chapter_num"] = i + 1
        return title
    return fallback_title


def extract_text(filename: str, raw: bytes) -> tuple[str, str]:
    """按扩展名提取文本。返回 (text, file_type)。PDF 交给 mineru（在路由层处理）。"""
    lower = filename.lower()
    if lower.endswith(".md") or lower.endswith(".markdown"):
        return raw.decode("utf-8", errors="ignore"), "md"
    if lower.endswith(".txt"):
        for enc in ("utf-8", "gb18030"):
            try:
                return raw.decode(enc), "txt"
            except UnicodeDecodeError:
                continue
        return raw.decode("utf-8", errors="ignore"), "txt"
    if lower.endswith(".pdf"):
        return "", "pdf"
    raise ValueError("不支持的文件类型，仅支持 TXT / Markdown / PDF")


async def create_from_upload(filename: str, raw: bytes) -> dict:
    """上传并做首次切片预览。返回 {document, split}，不落库章节。"""
    text, file_type = extract_text(filename, raw)
    if file_type == "pdf":
        # PDF 需经 MinerU 转换（由路由层提前处理为文本）
        raise ValueError("PDF 请先转换为 Markdown")
    if not text.strip():
        raise ValueError("文件内容为空")

    text = normalize_text(text)
    split = split_chapters(text, mode="auto")

    title = _drop_title_chapter(split, filename.rsplit(".", 1)[0][:80])

    doc_id = uuid.uuid4().hex[:12]
    doc = {
        "id": doc_id,
        "title": title,
        "author": "",
        "file_type": file_type,
        "file_hash": hashlib.md5(raw).hexdigest(),
        "source_text": text,
        "split_mode": split["matched_mode"],
        "total_chapters": len(split["chapters"]),
        "total_words": len(text),
    }
    await insert_document(doc)
    return {"document": doc, "split": split}


async def preview_reslice(doc_id: str, mode: str = "auto", custom_regex: Optional[str] = None, points: Optional[list[int]] = None) -> dict:
    doc = await get_document(doc_id)
    if not doc:
        raise ValueError("文档不存在")
    if points:
        # 手动断点：按字符偏移切片
        offsets = sorted(set(points))
        text = doc["source_text"]
        chapters = []
        for i, start in enumerate(offsets):
            end = offsets[i + 1] if i + 1 < len(offsets) else len(text)
            chunk = text[start:end].strip("\n")
            if not chunk:
                continue
            first_line = chunk.split("\n", 1)[0].strip()
            chapters.append({
                "chapter_num": len(chapters) + 1,
                "title": first_line[:40] or f"第 {len(chapters) + 1} 部分",
                "content": chunk,
                "word_count": len(chunk),
            })
        return {"chapters": chapters, "matched_mode": "points", "is_fallback": False, "message": "手动断点切片"}
    split = split_chapters(doc["source_text"], mode=mode, custom_regex=custom_regex)
    return split


async def infer_pattern(doc_id: str, titles: list[str]) -> dict:
    """从用户标记的章节标题推断切片正则（简化：识别常见前缀模式）。"""
    if not titles:
        raise ValueError("请先标记至少 2 个章节断点")
    text = (await get_document(doc_id))["source_text"]
    first = titles[0]
    if re.match(r"^第[0-9零〇一二两三四五六七八九十百千万]+章", first):
        return {"pattern": r"^\s*第[0-9零〇一二两三四五六七八九十百千万]+章.*$", "mode": "chapter_zh"}
    if re.match(r"^第[0-9零〇一二两三四五六七八九十百千万]+[回节卷部]", first):
        return {"pattern": r"^\s*第[0-9零〇一二两三四五六七八九十百千万]+[回节卷部].*$", "mode": "section_zh"}
    if re.match(r"^\d+[.、]", first):
        return {"pattern": r"^\s*\d+[.、].*$", "mode": "numbered"}
    if re.match(r"^[#]{1,3}\s", first):
        return {"pattern": r"^\s*#{1,3}\s+.+$", "mode": "markdown"}
    if re.match(r"^[一二三四五六七八九十]+[、.．]", first):
        return {"pattern": r"^\s*[一二三四五六七八九十]+[、.．].*$", "mode": "cn_numbered"}
    raise ValueError("无法从这些标题推断模式，请手动填正则")


async def confirm_split(doc_id: str, chapters: list[dict]) -> dict:
    """确认切片并落库。chapters 来自预览（可直接用当前 split 结果，或前端传回调整后的）。"""
    doc = await get_document(doc_id)
    if not doc:
        raise ValueError("文档不存在")
    # 若前端传回空，用最后一次自动切片结果重建（应用标题剔除，与上传预览一致）
    if not chapters:
        split = split_chapters(doc["source_text"], mode=doc.get("split_mode", "auto"))
        _drop_title_chapter(split, doc.get("title", ""))
        chapters = split["chapters"]
    # 规范化
    norm_chapters = [
        {"chapter_num": i + 1, "title": c.get("title", f"第 {i+1} 章"), "content": c["content"], "word_count": len(c["content"])}
        for i, c in enumerate(chapters)
    ]
    await replace_chapters(doc_id, norm_chapters)
    return {"ok": True, "total_chapters": len(norm_chapters)}
