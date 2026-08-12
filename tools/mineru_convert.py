#!/usr/bin/env python3
# CLI：PDF → Markdown（MinerU）。用法：
#   python mineru_convert.py input.pdf [output_dir]
import asyncio
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "backend" / "src"))
from utils.mineru_pdf import convert_pdf_to_markdown


async def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    pdf = Path(sys.argv[1])
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path.cwd() / "converted"
    raw = pdf.read_bytes()
    try:
        md = await convert_pdf_to_markdown(raw, pdf.name)
        target = out_dir / f"{pdf.stem}.md"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(md.read_text(encoding="utf-8", errors="ignore"), encoding="utf-8")
        print(f"✓ 转换完成: {target}")
    except Exception as e:
        print(f"✗ 转换失败: {e}")


if __name__ == "__main__":
    asyncio.run(main())
