# DeepSeek OpenAI 兼容客户端（非流式 JSON 模式）
import asyncio
import time

import httpx

from .secret_store import secret_store
from .config import DEFAULT_BASE_URL, DEFAULT_MODEL, DEFAULT_MAX_TOKENS

_llm_semaphore = asyncio.Semaphore(3)  # 并发上限

_TRANSIENT_STATUS = {429, 500, 502, 503, 504}


class LlmError(Exception):
    def __init__(self, kind: str, message: str):
        super().__init__(message)
        self.kind = kind  # timeout / http_error / parse_error / content_policy / unknown


def _mask_key(key: str) -> str:
    return (key[:4] + "…" + key[-4:]) if key else ""


async def _chat_once(
    messages: list[dict],
    *,
    temperature: float = 0.1,
    max_tokens: int = 4096,
    json_mode: bool = False,
) -> tuple[str, dict]:
    key = secret_store.resolve()
    if not key:
        raise LlmError("config", "未配置 DeepSeek API key")
    base_url = DEFAULT_BASE_URL.rstrip("/")
    payload = {
        "model": DEFAULT_MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    timeout = httpx.Timeout(120.0, connect=15.0)
    try:
        async with httpx.AsyncClient(timeout=timeout, trust_env=True) as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json=payload,
            )
    except (httpx.TimeoutException, httpx.ConnectError, httpx.ReadError) as e:
        raise LlmError("timeout", f"请求超时: {e.__class__.__name__}") from e

    if resp.status_code == 429:
        raise LlmError("http_error", "429 限流")
    if resp.status_code in _TRANSIENT_STATUS:
        raise LlmError("http_error", f"HTTP {resp.status_code}")
    if resp.status_code >= 400:
        raise LlmError("http_error", f"HTTP {resp.status_code}: {resp.text[:200]}")

    try:
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        usage = data.get("usage", {})
    except Exception as e:
        raise LlmError("parse_error", f"响应解析失败: {e}") from e
    return content, usage


async def llm_chat(
    messages: list[dict],
    *,
    temperature: float = 0.1,
    max_tokens: int = 4096,
    json_mode: bool = False,
    retries: int = 4,
) -> str:
    """带指数退避重试（瞬态错误）。返回文本内容。"""
    delay = 10
    last_err = None
    async with _llm_semaphore:
        for attempt in range(retries):
            try:
                content, _ = await _chat_once(
                    messages, temperature=temperature, max_tokens=max_tokens, json_mode=json_mode
                )
                return content
            except LlmError as e:
                if e.kind not in ("http_error", "timeout"):
                    raise  # 非瞬态错误直接抛
                last_err = e
                await asyncio.sleep(delay * (2**attempt))
    raise LlmError("http_error", f"重试耗尽: {last_err}")


async def llm_json(
    messages: list[dict],
    *,
    temperature: float = 0.1,
    max_tokens: int = 4096,
    json_mode: bool = False,
) -> dict:
    """调用并解析 JSON。自动修复截断。"""
    from .json_utils import extract_json, repair_truncated_json

    try:
        content = await llm_chat(messages, temperature=temperature, max_tokens=max_tokens, json_mode=json_mode)
        return extract_json(content)
    except ValueError:
        # 可能是截断 JSON，尝试修复再解析
        repaired = repair_truncated_json(content)
        return extract_json(repaired)
