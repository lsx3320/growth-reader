import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.models import ChapterFact, ChapterEvent, ChapterCharacter
import src.services.person_service as ps


def _make_facts():
    return [
        {"chapter_num": 1, "fact": ChapterFact(
            characters=[ChapterCharacter(name="陈明远")],
            events=[ChapterEvent(summary="出生", type="日常", participants=["陈明远"], location="青溪村")],
        )},
        {"chapter_num": 2, "fact": ChapterFact(
            characters=[ChapterCharacter(name="陈明远")],
            events=[ChapterEvent(summary="考入学堂", type="成就", key_turn=True, participants=["陈明远"], location="镇上")],
        )},
        {"chapter_num": 3, "fact": ChapterFact(
            characters=[ChapterCharacter(name="陈明远", new_aliases=["明远"])],
            events=[ChapterEvent(summary="出版著作", type="成就", participants=["明远"], location="省城")],
        )},
    ]


async def _mock_facts(doc_id):
    return _make_facts()


def test_aggregate():
    ps.all_facts = _mock_facts
    profiles = asyncio.run(ps.build_all_profiles("x"))
    assert "陈明远" in profiles
    p = profiles["陈明远"]
    assert len(p.experiences) == 3
    assert [e.chapter for e in p.experiences] == [1, 2, 3]
    assert "明远" in p.aliases  # 别名并入
    assert p.stats["key_turn_count"] == 1
    assert "青溪村" in p.stats["location_list"]
