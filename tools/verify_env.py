# 环境自检：node / python / mineru / DeepSeek key
import json
import os
import pathlib
import shutil
import sys


def check(name, ok, hint=""):
    mark = "✓" if ok else "✗"
    print(f"  {mark} {name}" + (f" — {hint}" if hint else ""))


def main():
    print("== 成长志环境自检 ==")
    check("Node", shutil.which("node"), "前端需要 Node 22+")
    check("Python 3.9+", sys.version_info >= (3, 9), sys.version.split()[0])
    check("MinerU", shutil.which("mineru"), "PDF 功能需要；TXT/MD 不需要")

    # DeepSeek key
    key = os.environ.get("DEEPSEEK_API_KEY", "")
    if not key:
        try:
            cfg = json.loads((pathlib.Path.home() / ".claude/settings.json").read_text())
            key = cfg.get("env", {}).get("ANTHROPIC_AUTH_TOKEN", "")
        except Exception:
            key = ""
    check("DeepSeek key", bool(key and key.startswith("sk-")), "env 或 ~/.claude/settings.json")

    frontend = pathlib.Path(__file__).parent.parent / "frontend"
    backend = pathlib.Path(__file__).parent.parent / "backend"
    check("frontend/node_modules", (frontend / "node_modules").exists(), "cd frontend && npm install")
    check("backend/.venv", (backend / ".venv").exists(), "cd backend && python -m venv .venv")


if __name__ == "__main__":
    main()
