# 人物关系图数据：nodes（人物，含中心度）+ edges（关系，含类型/强度）
from typing import Optional
from .person_service import build_all_profiles


async def get_relation_graph(doc_id: str, focus: Optional[str] = None, max_nodes: int = 40) -> dict:
    """构建人物关系网络。
    - focus: 指定主角（居中展示）；默认取经历最多的人物。
    - max_nodes: 最多展示的节点数（按重要度截断）。
    """
    profiles = await build_all_profiles(doc_id)
    if not profiles:
        return {"nodes": [], "edges": []}

    # 按重要度排序（经历数）
    ranked = sorted(profiles.items(), key=lambda kv: kv[1].stats.get("experience_count", 0), reverse=True)
    main_name = focus or (ranked[0][0] if ranked else "")
    if main_name not in profiles and main_name:
        return {"nodes": [], "edges": []}

    # 收集与主角相关的节点 + 人物间已识别关系
    nodes_map: dict[str, dict] = {}
    edges: list[dict] = []

    def ensure(name: str):
        if name not in nodes_map and name in profiles:
            p = profiles[name]
            nodes_map[name] = {
                "id": name,
                "name": name,
                "experience_count": p.stats.get("experience_count", 0),
                "appearance_chapters": len(p.appearances),
                "is_main": name == main_name,
            }

    ensure(main_name)

    # 主角的关系（来自 PersonProfile.relations）
    main_relations = profiles[main_name].relations
    for r in main_relations:
        ensure(r.other_person)
        edges.append({
            "source": main_name,
            "target": r.other_person,
            "type": r.relation_type,
            "first_chapter": r.first_chapter,
            "is_main_link": True,
        })

    # 若主角关系不足，补充其他人物间的关系（按经历数取 top 人物）
    if len(edges) < 10:
        for other_name, other_p in ranked[1:max_nodes]:
            if other_name in nodes_map:
                continue
            for r in other_p.relations:
                if r.other_person in nodes_map or r.other_person == main_name:
                    ensure(other_name)
                    edges.append({
                        "source": other_name,
                        "target": r.other_person,
                        "type": r.relation_type,
                        "first_chapter": r.first_chapter,
                        "is_main_link": False,
                    })
                    break
            if len(nodes_map) >= max_nodes:
                break

    # 按关系强度给边权重：同一个人物关系去重，选最早章节
    seen_edges: dict[tuple, dict] = {}
    for e in edges:
        key = tuple(sorted((e["source"], e["target"])))
        if key not in seen_edges or e["first_chapter"] < seen_edges[key]["first_chapter"]:
            seen_edges[key] = e
    edges = list(seen_edges.values())
    edges.sort(key=lambda e: e["first_chapter"])

    nodes = sorted(nodes_map.values(), key=lambda n: (-n["experience_count"], n["name"]))
    return {"nodes": nodes, "edges": edges, "main": main_name}
