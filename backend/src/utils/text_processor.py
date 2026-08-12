# 文本归一化
import re


def normalize_text(text: str) -> str:
    """统一换行、折叠连续空行、清理噪音行。"""
    if not text:
        return ""
    s = text.replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(r"\n{4,}", "\n\n\n", s)
    s = re.sub(r"[ \t　]{2,}", " ", s)
    # 去掉 URL / 纯符号噪音行
    lines = [l for l in s.split("\n") if not re.fullmatch(r"\s*(https?://\S+|[#*_\-=]{3,})\s*", l)]
    return "\n".join(lines).strip()
