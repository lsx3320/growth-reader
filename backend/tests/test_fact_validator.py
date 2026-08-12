import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.extraction.fact_validator import (
    validate_character_name, is_generic_name, normalize_event_type,
)


def test_generic_names():
    assert is_generic_name("老者")
    assert is_generic_name("众人")
    assert is_generic_name("他们")
    assert not is_generic_name("陈明远")


def test_validate_character_name():
    assert validate_character_name("陈明远") == "陈明远"
    assert validate_character_name("  ") is None
    assert validate_character_name("老者") is None


def test_normalize_event_type():
    assert normalize_event_type("成长") == "成长"
    assert normalize_event_type("失败") == "挫折"
    assert normalize_event_type("突破") == "转折"
    assert normalize_event_type("未知类型") == "日常"
