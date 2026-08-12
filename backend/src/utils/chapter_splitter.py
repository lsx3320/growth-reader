# 章节切分引擎：多正则评分择优 + 回退链 + 后处理。
# 精简移植自 AI-Reader-V2 的 chapter_splitter.py，聚焦传记/章节式资料。
from typing import Optional
import re

_FIXED_SPLIT_CHARS = 8000
_MAX_CHAPTER_CHARS = 50000

# 7 种章节标题正则（按优先级列出，评分择优）
_PATTERNS = {
    "chapter_zh": re.compile(
        r"^\s*(?:第[零〇一二两三四五六七八九十百千万\d]+[部].+?)?"
        r"(?:第[零〇一二两三四五六七八九十百千万\d]+[章回节卷部集]|"
        r"番外[零〇一二两三四五六七八九十百千万\d]*|楔子|引子|序[言章曲]|后记|尾声|完本感言)"
        r"[ 　]?.*$",  # 章号后可接标题（可无空格："第一章少年"；也匹配裸"第一章"）
        re.MULTILINE,
    ),
    "section_zh": re.compile(
        r"^\s*[（(]?第[零〇一二两三四五六七八九十百千万\d]+[幕场部](?:[ 　]|$)|"
        r"^\s*[（(]?卷[零〇一二两三四五六七八九十百千万\d]*|"
        r"^\s*第[零〇一二两三四五六七八九十百千万\d]+[回节幕场]|"
        r"^\s*[一二三四五六七八九十百千万]+[ 　]+\S+$",  # 中文数字+空格+标题（避免误匹配"七岁那年"）
        re.MULTILINE,
    ),
    "cn_numbered": re.compile(
        r"^([零〇一二两三四五六七八九十百千万]+)、(\S.*)$", re.MULTILINE
    ),
    "numbered": re.compile(
        r"^(\d{1,4})[\.．、]\s*(?=\S)(\S.*)$", re.MULTILINE  # 允许分隔符后空格
    ),
    "chapter_en": re.compile(
        r"^(CHAPTER|PART|PROLOGUE|EPILOGUE)\s+\S.*$",  # 支持 "CHAPTER ONE" / "CHAPTER 1: Title"
        re.IGNORECASE | re.MULTILINE
    ),
    "markdown": re.compile(r"^#{1,3}\s+(.+)$", re.MULTILINE),
    "separator": re.compile(r"^\s*[-=]{3,}\s*$", re.MULTILINE),
}

# 外层结构模式（章/卷/节等强信号，优先于内层数字列表）
_OUTER_PATTERNS = ("chapter_zh", "section_zh", "markdown", "chapter_en")

_NUMBER_WORDS = "零〇一二两三四五六七八九十百千万"


def _split_body(text: str) -> list[str]:
    """按行保留（用于标题检测）与按字符保留（用于正文切片）都需要行边界信息。
    这里把文本规整成行列表，正文由行拼回。"""
    norm = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = norm.split("\n")
    return lines


def _clean_lines(lines: list[str]) -> list[str]:
    return [l.rstrip() for l in lines]


def _score_mode(text: str, pattern_name: str, matches: list[re.Match]) -> float:
    """参考 _score_mode：匹配数、章长均匀度、微章惩罚、编号重置惩罚。"""
    if not matches:
        return 0
    # 用匹配位置切分章节长度
    positions = [m.start() for m in matches] + [len(text)]
    lengths = [positions[i + 1] - positions[i] for i in range(len(positions) - 1)]
    n = len(lengths)
    if n == 0:
        return 0
    mean = sum(lengths) / n
    # 均匀度：变异系数 CV（越小越好 → 得分越高）
    cv = (sum((l - mean) ** 2 for l in lengths) / n) ** 0.5 / max(mean, 1)
    score = n * 100 - cv * 50
    # 微章惩罚（<200 字的章）
    micro = sum(1 for l in lengths if l < 200)
    score -= micro * 15
    # 编号重置惩罚：相邻编号回退则罚（简化：标题含"第"且模式匹配很多短章时）
    if pattern_name in ("chapter_zh", "section_zh"):
        titles = [text[m.start():m.start() + 12] for m in matches]
        reset = sum(1 for i in range(1, len(titles)) if _title_num(titles[i]) and _title_num(titles[i - 1]) and _title_num(titles[i]) < _title_num(titles[i - 1]))
        score -= reset * 8
    return max(score, 0)


def _title_num(t: str) -> int:
    """提取标题里的阿拉伯数字序号（用于编号重置检测），无则 0。"""
    m = re.search(r"\d{1,4}", t)
    return int(m.group()) if m else 0


def _nested_inside(inner_matches: list, outer_matches: list) -> bool:
    """inner 的所有匹配 start 都落在某个 outer 章节区间 [start, next_start) 内。"""
    ranges = []
    for i, m in enumerate(outer_matches):
        nxt = outer_matches[i + 1].start() if i + 1 < len(outer_matches) else None
        ranges.append((m.start(), nxt))
    for m in inner_matches:
        pos = m.start()
        ok = False
        for s, e in ranges:
            if e is None:
                if pos >= s:
                    ok = True
                    break
            elif s <= pos < e:
                ok = True
                break
        if not ok:
            return False
    return True


def _auto_detect(text: str) -> tuple[str, list]:
    """遍历全部模式评分择优，并做层级嵌套检测（外层章优先于内层数字列表）。"""
    all_matches: dict[str, list] = {}
    for name, pattern in _PATTERNS.items():
        matches = list(pattern.finditer(text))
        if len(matches) >= 1:
            all_matches[name] = matches

    if not all_matches:
        return None, []

    best_name, best_matches, best_score = None, [], 0
    for name, matches in all_matches.items():
        score = _score_mode(text, name, matches)
        if score > best_score:
            best_name, best_matches, best_score = name, matches, score

    # 嵌套检测：若最佳是内层模式（数字/中文数字列表），且全部匹配嵌套在某个外层结构内，则外层优先
    if best_name in ("numbered", "cn_numbered", "separator"):
        for outer_name in _OUTER_PATTERNS:
            outer_matches = all_matches.get(outer_name)
            if outer_matches and len(outer_matches) >= 2 and _nested_inside(best_matches, outer_matches):
                return outer_name, outer_matches
    return best_name, best_matches


def _heuristic_title_split(lines: list[str]) -> list[int]:
    """候选标题行：短、无正文标点、前一行空行。返回标题行索引。"""
    idxs = []
    prev_blank = True  # 首行视作前有空行
    for i, line in enumerate(lines):
        s = line.strip()
        if not s:
            prev_blank = True
            continue
        is_candidate = (
            prev_blank
            and len(s) <= 30
            and not re.search(r"[。，；：！？…、]", s)
            and not re.fullmatch(r"[\d\s\W]+", s)
        )
        if is_candidate:
            idxs.append(i)
        prev_blank = False
    return idxs


def _fixed_size_split(text: str) -> list[int]:
    """固定字数兜底：约 8000 字一块，找最近换行处切。返回字符切分位置。"""
    positions = []
    i = _FIXED_SPLIT_CHARS
    while i < len(text):
        window = text[max(0, i - 400):i + 400]
        nl = window.rfind("\n")
        if nl >= 0:
            i = max(0, i - 400) + nl
        positions.append(i)
        i += _FIXED_SPLIT_CHARS
    return positions


def _build_chapters(text: str, title_starts: list[int]) -> list[dict]:
    """由标题字符偏移构建章节。title_starts 是文本中的字符偏移（非行号）。"""
    offsets = sorted(set(title_starts))
    if not offsets:
        offsets = [0]
    chapters = []
    for i, start in enumerate(offsets):
        end = offsets[i + 1] if i + 1 < len(offsets) else len(text)
        chunk = text[start:end].strip("\n")
        if not chunk:
            continue
        first_line = chunk.split("\n", 1)[0].strip()
        title = first_line[:40]
        # 标题行本身从正文中剥离（若标题就是该行）
        body = chunk
        chapters.append({"chapter_num": i + 1, "title": title, "content": body, "word_count": len(body)})
    return chapters


def _dedup_adjacent(chapters: list[dict]) -> list[dict]:
    """相邻重复标题合并（参考 _dedup_adjacent_chapters）。"""
    out = []
    seen_titles = set()
    for ch in chapters:
        t = ch["title"]
        if t and t in seen_titles:
            # 与上一个同标题合并
            out[-1]["content"] += "\n" + ch["content"]
            out[-1]["word_count"] += ch["word_count"]
            continue
        seen_titles.add(t)
        out.append(ch)
    # 重新编号
    for i, ch in enumerate(out):
        ch["chapter_num"] = i + 1
    return out


def _subsplit_oversized(chapters: list[dict]) -> list[dict]:
    """超过 50k 字的章拆成 (1)(2) 子块。"""
    out = []
    for ch in chapters:
        if ch["word_count"] <= _MAX_CHAPTER_CHARS:
            out.append(ch)
            continue
        parts = _fixed_size_split(ch["content"])
        starts = [0] + parts
        for i, s in enumerate(starts):
            e = starts[i + 1] if i + 1 < len(starts) else len(ch["content"])
            seg = ch["content"][s:e].strip("\n")
            if not seg:
                continue
            out.append({
                "chapter_num": len(out) + 1,
                "title": f"{ch['title']} ({i + 1})",
                "content": seg,
                "word_count": len(seg),
            })
    return out


def split_chapters(text: str, mode: str = "auto", custom_regex: Optional[str] = None) -> dict:
    """主入口。返回 {chapters, matched_mode, is_fallback, message}。
    mode: auto / <pattern_name> / fixed；custom_regex: 用户自定义正则。"""
    text = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    if not text.strip():
        return {"chapters": [], "matched_mode": mode, "is_fallback": True, "message": "空文本"}

    # 1) 自定义正则
    if custom_regex:
        try:
            pat = re.compile(custom_regex, re.MULTILINE)
            matches = list(pat.finditer(text))
            if len(matches) >= 2:
                starts = [m.start() for m in matches]
                chapters = _build_chapters(text, starts)
                chapters = _dedup_adjacent(chapters)
                return {"chapters": chapters, "matched_mode": "custom", "is_fallback": False, "message": "自定义正则"}

        except re.error:
            return {"chapters": [], "matched_mode": mode, "is_fallback": True, "message": "正则无效"}

    # 2) 指定模式或自动
    if mode in _PATTERNS:
        matches = list(_PATTERNS[mode].finditer(text))
        if matches:
            starts = [m.start() for m in matches]
            chapters = _build_chapters(text, starts)
            chapters = _dedup_adjacent(chapters)
            return {"chapters": chapters, "matched_mode": mode, "is_fallback": False, "message": mode}

    best_name, matches = _auto_detect(text)
    if best_name and len(matches) >= 2:
        starts = [m.start() for m in matches]
        chapters = _build_chapters(text, starts)
        chapters = _dedup_adjacent(chapters)
        chapters = _subsplit_oversized(chapters)
        return {"chapters": chapters, "matched_mode": best_name, "is_fallback": False, "message": best_name}

    # 3) 回退链：分页模式 → 启发式标题 → 固定字数
    lines = _split_body(text)
    # 分页模式：`书名(N)` 重复行
    pagination = re.compile(r"^\s*.{1,40}\(\d+\)\s*$")
    page_starts = [i for i, l in enumerate(lines) if pagination.match(l.strip())]
    if len(page_starts) >= 3:
        char_offsets = []
        pos = 0
        for i, l in enumerate(lines):
            if i in page_starts:
                char_offsets.append(pos)
            pos += len(l) + 1
        chapters = _build_chapters(text, char_offsets)
        chapters = _dedup_adjacent(chapters)
        return {"chapters": chapters, "matched_mode": "pagination", "is_fallback": True, "message": "分页模式"}

    # 启发式标题
    title_lines = _heuristic_title_split(lines)
    if len(title_lines) >= 3:
        char_offsets = []
        pos = 0
        for i, l in enumerate(lines):
            if i in title_lines:
                char_offsets.append(pos)
            pos += len(l) + 1
        chapters = _build_chapters(text, char_offsets)
        chapters = _dedup_adjacent(chapters)
        return {"chapters": chapters, "matched_mode": "heuristic", "is_fallback": True, "message": "启发式标题"}

    # 固定字数
    parts = _fixed_size_split(text)
    starts = [0] + parts
    chapters = []
    for i, s in enumerate(starts):
        e = starts[i + 1] if i + 1 < len(starts) else len(text)
        seg = text[s:e].strip("\n")
        if not seg:
            continue
        chapters.append({"chapter_num": len(chapters) + 1, "title": f"第 {len(chapters) + 1} 部分", "content": seg, "word_count": len(seg)})
    return {"chapters": chapters, "matched_mode": "fixed", "is_fallback": True, "message": "固定字数切片"}
