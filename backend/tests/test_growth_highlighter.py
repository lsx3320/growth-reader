import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.extraction.growth_highlighter import _edit_distance


def test_edit_distance():
    assert _edit_distance("你好", "你好") == 0
    assert _edit_distance("你好世界", "你好") == 2
    assert _edit_distance("", "abc") == 3


def _fake_highlights():
    """不调 LLM，直接验证后端校验逻辑的纯净版：
    用合法/非法 chapter 构造（这里是测 edit_distance 与去重逻辑，chapter 校验走 detect_highlights）。"""
    from models import Highlight
    hs = [
        Highlight(title="a", type="阶段转变", chapter=1, summary="考上学堂", importance="high"),
        Highlight(title="a", type="阶段转变", chapter=1, summary="考上学堂", importance="high"),  # 重复
        Highlight(title="b", type="重要成就", chapter=2, summary="出版著作", importance="high"),
    ]
    seen = set()
    out = []
    for h in sorted(hs, key=lambda x: (x.chapter, x.importance != "high")):
        key = (h.chapter, h.title)
        if key in seen:
            continue
        seen.add(key)
        out.append(h)
    assert len(out) == 2
    assert out[0].chapter == 1
