# FastAPI 入口
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db.sqlite_db import init_db, get_connection, fetch_one
from .infra.secret_store import secret_store
from .infra.config import DEFAULT_BASE_URL, DEFAULT_MODEL, DEFAULT_MAX_TOKENS
from .api.routes import documents, analysis, persons, timeline, journey, relations


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # 恢复数据库里保存的 key / 连接设置
    db = await get_connection()
    try:
        row = await fetch_one(db, "SELECT value FROM app_settings WHERE key='llm_api_key'")
        if row:
            secret_store.set_db_key(row["value"])
    finally:
        await db.close()
    # 恢复卡住的运行中任务为 paused（后续 analysis_service 实现后接入）
    yield


app = FastAPI(title="成长志", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(documents.router)
app.include_router(analysis.router)
app.include_router(persons.router)
app.include_router(timeline.router)
app.include_router(journey.router)
app.include_router(relations.router)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "llm_configured": secret_store.configured(),
        "model": DEFAULT_MODEL,
    }


@app.get("/api/settings/llm")
async def get_llm_settings():
    key = secret_store.resolve()
    masked = (key[:4] + "…" + key[-4:]) if key else ""
    return {
        "base_url": DEFAULT_BASE_URL,
        "model": DEFAULT_MODEL,
        "max_tokens": DEFAULT_MAX_TOKENS,
        "api_key_masked": masked,
        "configured": bool(key),
    }


@app.put("/api/settings/llm")
async def save_llm_settings(payload: dict):
    base_url = str(payload.get("base_url") or DEFAULT_BASE_URL)
    model = str(payload.get("model") or DEFAULT_MODEL)
    max_tokens = int(payload.get("max_tokens") or DEFAULT_MAX_TOKENS)
    api_key = str(payload.get("api_key") or "").strip()

    db = await get_connection()
    try:
        if api_key:
            secret_store.set_runtime_key(api_key)
            await db.execute(
                "INSERT INTO app_settings(key, value, updated_at) VALUES('llm_api_key', ?, datetime('now')) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')",
                (api_key,),
            )
        await db.commit()
    finally:
        await db.close()

    key = secret_store.resolve()
    return {
        "base_url": base_url,
        "model": model,
        "max_tokens": max_tokens,
        "api_key_masked": (key[:4] + "…" + key[-4:]) if key else "",
        "configured": bool(key),
    }


@app.get("/api/settings/llm/test")
async def test_llm():
    """连通性测试：用当前 key 打一条最小请求。"""
    from .infra.openai_client import llm_chat
    try:
        reply = await llm_chat(
            messages=[{"role": "user", "content": "回复一个字：好"}],
            max_tokens=4,
            temperature=0,
        )
        return {"ok": True, "reply": reply[:30]}
    except Exception as e:
        return {"ok": False, "error": str(e)[:200]}
