import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.utils.chapter_splitter import split_chapters


def test_chapter_zh_basic():
    text = "第一章 少年\n内容一\n第二章 求学\n内容二\n第三章 挫折\n内容三"
    r = split_chapters(text)
    assert len(r["chapters"]) == 3
    assert r["chapters"][0]["title"].startswith("第一章")
    assert not r["is_fallback"]


def test_numbered_sections():
    text = "1. 出生\n内容\n2. 成长\n内容\n3. 成就\n内容"
    r = split_chapters(text)
    assert len(r["chapters"]) == 3


def test_markdown_headers():
    text = "# 第一章\n内容\n# 第二章\n内容"
    r = split_chapters(text)
    assert len(r["chapters"]) == 2


def test_fixed_size_fallback():
    text = "山间的小路蜿蜒向前。" * 4000  # 无标题，触发固定字数
    r = split_chapters(text)
    assert len(r["chapters"]) >= 1
    assert r["is_fallback"]


def test_sample_biography():
    p = Path(__file__).parent.parent / "sample_documents" / "示例人物传记.md"
    r = split_chapters(p.read_text(encoding="utf-8"))
    # 6 章：H1 文档标题 + 5 个"第X章"（document_service 层会剔除标题章）
    assert len(r["chapters"]) == 6
    assert not r["is_fallback"]
    assert r["chapters"][1]["title"].startswith("## 第一章")
