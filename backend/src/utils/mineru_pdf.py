# MinerU PDF → Markdown 转换（可选路径）
import asyncio
import shutil
import tempfile
from pathlib import Path

from ..infra.config import UPLOAD_DIR


class MinerUNotInstalled(Exception):
    pass


async def convert_pdf_to_markdown(raw: bytes, filename: str) -> Path:
    """用 MinerU CLI 把 PDF 转成 Markdown，返回生成的 .md 文件路径。
    MinerU 未安装时抛 MinerUNotInstalled。"""
    if not shutil.which("mineru"):
        raise MinerUNotInstalled(
            "处理 PDF 需要安装 MinerU。运行 tools/install_mineru.sh，或改用 TXT/Markdown。"
        )

    job_dir = UPLOAD_DIR / "pdf_jobs" / filename.replace(".pdf", "")
    job_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = job_dir / "input.pdf"
    pdf_path.write_bytes(raw)

    out_dir = job_dir / "out"
    out_dir.mkdir(parents=True, exist_ok=True)

    proc = await asyncio.create_subprocess_exec(
        "mineru", "-p", str(pdf_path), "-o", str(out_dir), "--output-format", "markdown",
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        await asyncio.wait_for(proc.wait(), timeout=600)
    except asyncio.TimeoutError:
        proc.kill()
        raise RuntimeError("MinerU 转换超时（>10 分钟）")

    mds = list(out_dir.rglob("*.md"))
    if not mds:
        raise RuntimeError("MinerU 转换完成但未生成 Markdown 文件")
    return mds[0]
