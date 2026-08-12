# 事实校验：泛称过滤 + 名称归一 + 字段清洗
from typing import Optional
import re

_GENERIC_NAMES = {
    "老者", "少年", "少女", "众人", "家人", "父亲", "母亲", "人们", "大家",
    "自己", "他们", "她们", "他", "她", "我", "你", "路人", "仆人", "丫鬟",
    "士兵", "村民", "书生", "和尚", "道士", "官员", "百姓", "孩子",
}

_STOP_TYPES = {"日常"}


def is_generic_name(name: str) -> bool:
    return name in _GENERIC_NAMES or len(name.strip()) < 2


def validate_character_name(name: str) -> Optional[str]:
    name = (name or "").strip()
    if not name or is_generic_name(name):
        return None
    return name[:30]


def validate_location_name(name: str) -> Optional[str]:
    name = (name or "").strip()
    if not name or is_generic_name(name):
        return None
    return name[:30]


def validate_relation_type(rel_type: str) -> str:
    rel_type = (rel_type or "").strip()
    return rel_type[:20] or "未知关系"


def normalize_event_type(t: str) -> str:
    valid = {"成长", "挫折", "转折", "成就", "社交", "旅行", "战斗", "日常"}
    t = (t or "").strip()
    if t not in valid:
        # 映射常见变体
        mapping = {
            "成长经历": "成长", "失败": "挫折", "低谷": "挫折", "突破": "转折",
            "成功": "成就", "庆祝": "社交", "移动": "旅行", "迁徙": "旅行",
            "冲突": "战斗", "战争": "战斗", "平时": "日常",
        }
        return mapping.get(t, "日常")
    return t
