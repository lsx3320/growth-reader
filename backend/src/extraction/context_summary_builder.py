# 前序上下文摘要：把已知人物/地点注入逐章提取 prompt
from ..models import ChapterFact, parse_chapter_fact


def build_context(prior_facts: list[dict], max_persons: int = 30, max_locations: int = 40) -> str:
    """prior_facts: [{chapter_num, fact: ChapterFact}]，按章序。"""
    persons: dict[str, list[str]] = {}
    locations: set[str] = set()
    relations: set[str] = set()
    for item in prior_facts:
        fact: ChapterFact = item["fact"]
        for ch in fact.characters:
            if ch.name not in persons:
                persons[ch.name] = []
            for a in ch.new_aliases:
                if a not in persons[ch.name]:
                    persons[ch.name].append(a)
        for loc in fact.locations:
            locations.add(loc.name)
        for r in fact.relationships:
            relations.add(f"{r.person_a} 与 {r.person_b}：{r.relation_type}")

    lines = []
    if persons:
        top = sorted(persons.items(), key=lambda kv: -len(kv[1]))[:max_persons]
        person_lines = []
        for name, aliases in top:
            alias_str = f"（别名：{'、'.join(aliases)}）" if aliases else ""
            person_lines.append(f"- {name}{alias_str}")
        lines.append("已知人物：\n" + "\n".join(person_lines))

    if relations:
        lines.append("已知关系（最近）：\n" + "\n".join(f"- {r}" for r in list(relations)[-20:]))

    if locations:
        lines.append("已知地点：\n" + "、".join(list(locations)[-max_locations:]))

    return "\n\n".join(lines) if lines else "（无前序上下文）"
