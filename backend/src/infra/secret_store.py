# DeepSeek key 解析：env → ~/.claude/settings.json → 数据库 app_settings → 内存覆盖
from typing import Optional
import json
import os
import pathlib


def _from_env() -> Optional[str]:
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    return key or None


def _from_claude_settings() -> Optional[str]:
    try:
        p = pathlib.Path.home() / ".claude" / "settings.json"
        cfg = json.loads(p.read_text(encoding="utf-8"))
        key = cfg.get("env", {}).get("ANTHROPIC_AUTH_TOKEN", "")
        if isinstance(key, str) and key.startswith("sk-"):
            return key.strip()
    except Exception:
        pass
    return None


class SecretStore:
    """四级回退：env → ~/.claude/settings.json → app_settings(DB) → 运行期覆盖。"""

    def __init__(self):
        self._runtime_key: Optional[str] = None  # SettingsPage 保存的内存覆盖
        self._db_key: Optional[str] = None       # 数据库 app_settings 里的 key

    def set_runtime_key(self, key: Optional[str]):
        self._runtime_key = (key or "").strip() or None

    def set_db_key(self, key: Optional[str]):
        self._db_key = (key or "").strip() or None

    def resolve(self) -> Optional[str]:
        for candidate in (self._runtime_key, self._db_key, _from_env(), _from_claude_settings()):
            if candidate:
                return candidate
        return None

    def configured(self) -> bool:
        return bool(self.resolve())


secret_store = SecretStore()
