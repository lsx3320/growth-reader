# 核心数据模型：ChapterFact / 人物档案 / 成长亮点 / 切片结果
from typing import Any, List, Optional
from pydantic import BaseModel, Field


# ---------- 切片 ----------
class ChapterInfo(BaseModel):
    chapter_num: int
    title: str
    content: str
    word_count: int = 0


class SplitResult(BaseModel):
    chapters: List[ChapterInfo]
    matched_mode: str = "auto"
    is_fallback: bool = False
    message: str = ""


# ---------- 逐章事实 ----------
class ChapterCharacter(BaseModel):
    name: str
    new_aliases: List[str] = Field(default_factory=list)


class ChapterEvent(BaseModel):
    summary: str
    type: str = "日常"  # 成长/挫折/转折/成就/社交/旅行/战斗/日常
    location: Optional[str] = None
    time: str = "不详"
    participants: List[str] = Field(default_factory=list)
    key_turn: bool = False
    growth_insight: Optional[str] = None
    importance: str = "medium"  # high/medium/low


class ChapterLocation(BaseModel):
    name: str
    location_type: str = "地点"


class ChapterRelation(BaseModel):
    person_a: str
    person_b: str
    relation_type: str
    is_new: bool = False
    evidence: Optional[str] = None


class ChapterFact(BaseModel):
    characters: List[ChapterCharacter] = Field(default_factory=list)
    events: List[ChapterEvent] = Field(default_factory=list)
    locations: List[ChapterLocation] = Field(default_factory=list)
    relationships: List[ChapterRelation] = Field(default_factory=list)
    key_quote: Optional[str] = None


# ---------- 人物经历与成长亮点 ----------
class Experience(BaseModel):
    chapter: int
    summary: str
    type: str = "日常"
    location: Optional[str] = None
    time: str = "不详"
    key_turn: bool = False
    growth_insight: Optional[str] = None
    importance: str = "medium"


class Highlight(BaseModel):
    title: str
    type: str  # 阶段转变/重要成就/挫折低谷/关键抉择/重大转折
    chapter: int
    time: str = "不详"
    location: Optional[str] = None
    phase: Optional[str] = None
    summary: str
    importance: str = "medium"


class PersonRelation(BaseModel):
    other_person: str
    relation_type: str
    first_chapter: int = 0


class PersonProfile(BaseModel):
    name: str
    aliases: List[str] = Field(default_factory=list)
    appearances: List[int] = Field(default_factory=list)  # 出现章节列表
    experiences: List[Experience] = Field(default_factory=list)
    relations: List[PersonRelation] = Field(default_factory=list)
    growth_summary: Optional[str] = None
    stats: dict = Field(default_factory=dict)
    highlights: List[Highlight] = Field(default_factory=list)


# ---------- 时间线 / 旅程 ----------
class TimelineEvent(BaseModel):
    id: str
    chapter: int
    summary: str
    type: str
    importance: str = "medium"
    participants: List[str] = Field(default_factory=list)
    location: Optional[str] = None
    key_turn: bool = False


class JourneyPoint(BaseModel):
    location: str
    chapter: int
    time: str = "不详"
    experience: Optional[str] = None
    stay_chapters: int = 1


class LlmSettings(BaseModel):
    base_url: str
    model: str
    max_tokens: int = 8192
    api_key_masked: str = ""


# 供 JSON 解析时容错用
def parse_chapter_fact(raw: str) -> ChapterFact:
    import json
    data = json.loads(raw)
    # 字段名归一（LLM 常见变体）
    if isinstance(data, list):
        data = {"characters": [], "events": data, "locations": [], "relationships": []}
    for key in ("characters", "events", "locations", "relationships", "key_quote"):
        if key not in data:
            data[key] = [] if key != "key_quote" else None
    return ChapterFact.model_validate(data)
