# PDF → Markdown 转换
# 优先 pymupdf4llm（轻量、无模型、速度快，适合含文本层的 PDF）；
# 扫描件（无文本层）回退提示安装 MinerU 做 OCR。
import tempfile
from pathlib import Path


class NoTextLayerError(Exception):
    pass


def pdf_to_markdown(raw: bytes, filename: str = "input.pdf") -> str:
    """把 PDF 转成 Markdown 文本。扫描件抛 NoTextLayerError。"""
    import pymupdf4llm

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
        f.write(raw)
        path = f.name
    try:
        md = pymupdf4llm.to_markdown(path)
    except Exception as e:
        raise RuntimeError(f"PDF 解析失败：{e}") from e
    finally:
        Path(path).unlink(missing_ok=True)

    text = (md or "").strip()
    if len(text) < 20:
        raise NoTextLayerError(
            "该 PDF 没有可提取的文本层（可能是扫描件）。"
            "请运行 tools/install_mineru.sh 安装 MinerU 做 OCR，"
            "或把内容另存为 TXT/Markdown 后上传。"
        )
    return text
