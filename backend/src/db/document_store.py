# documents / chapters 表的读写
from typing import Optional
from .sqlite_db import get_connection, fetch_one


async def insert_document(doc: dict) -> None:
    db = await get_connection()
    try:
        await db.execute(
            """INSERT INTO documents(id,title,author,file_type,file_hash,source_text,split_mode,total_chapters,total_words)
               VALUES(?,?,?,?,?,?,?,?,?)""",
            (doc["id"], doc["title"], doc.get("author", ""), doc["file_type"], doc.get("file_hash", ""),
             doc["source_text"], doc.get("split_mode", "auto"), doc.get("total_chapters", 0), doc.get("total_words", 0)),
        )
        await db.commit()
    finally:
        await db.close()


async def list_documents() -> list[dict]:
    db = await get_connection()
    try:
        rows = await db.execute_fetchall(
            """SELECT id,title,author,file_type,total_chapters,total_words,prescan_status,highlight_status,created_at,updated_at
               FROM documents ORDER BY created_at DESC"""
        )
        return [dict(r) for r in rows]
    finally:
        await db.close()


async def get_document(doc_id: str) -> Optional[dict]:
    db = await get_connection()
    try:
        row = await fetch_one(db, "SELECT * FROM documents WHERE id=?", (doc_id,))
        return dict(row) if row else None
    finally:
        await db.close()


async def delete_document(doc_id: str) -> None:
    db = await get_connection()
    try:
        await db.execute("DELETE FROM documents WHERE id=?", (doc_id,))
        await db.commit()
    finally:
        await db.close()


async def replace_chapters(doc_id: str, chapters: list[dict]) -> None:
    """确认切片时整体替换章节。"""
    db = await get_connection()
    try:
        await db.execute("DELETE FROM chapters WHERE document_id=?", (doc_id,))
        for ch in chapters:
            await db.execute(
                """INSERT INTO chapters(document_id,chapter_num,title,content,word_count)
                   VALUES(?,?,?,?,?)""",
                (doc_id, ch["chapter_num"], ch["title"], ch["content"], ch["word_count"]),
            )
        await db.execute(
            "UPDATE documents SET total_chapters=?, total_words=?, updated_at=datetime('now') WHERE id=?",
            (len(chapters), sum(c["word_count"] for c in chapters), doc_id),
        )
        await db.commit()
    finally:
        await db.close()


async def list_chapters(doc_id: str) -> list[dict]:
    db = await get_connection()
    try:
        rows = await db.execute_fetchall(
            """SELECT chapter_num,title,word_count,analysis_status,is_excluded FROM chapters
               WHERE document_id=? AND is_excluded=0 ORDER BY chapter_num""",
            (doc_id,),
        )
        return [dict(r) for r in rows]
    finally:
        await db.close()


async def get_chapter(doc_id: str, chapter_num: int) -> Optional[dict]:
    db = await get_connection()
    try:
        row = await fetch_one(db, 
            "SELECT * FROM chapters WHERE document_id=? AND chapter_num=?",
            (doc_id, chapter_num),
        )
        return dict(row) if row else None
    finally:
        await db.close()


async def update_chapter_status(doc_id: str, chapter_num: int, status: str, error: Optional[str] = None, error_type: Optional[str] = None) -> None:
    db = await get_connection()
    try:
        await db.execute(
            """UPDATE chapters SET analysis_status=?, analysis_error=?, analysis_error_type=? WHERE document_id=? AND chapter_num=?""",
            (status, error, error_type, doc_id, chapter_num),
        )
        await db.commit()
    finally:
        await db.close()
