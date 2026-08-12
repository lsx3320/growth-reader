# JSON 解析与修复工具
import json
import re


def extract_json(text: str):
    """从 LLM 输出中提取 JSON 对象。兼容 ```json 代码块、前后多余文本、数组。"""
    if not text:
        raise ValueError("空输出")
    s = text.strip()
    # 去掉 ```json 代码块围栏
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", s, re.S)
    if fence:
        s = fence.group(1).strip()
    try:
        return json.loads(s)
    except json.JSONDecodeError:
        pass
    # 找最外层花括号/方括号
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        start = s.find(open_ch)
        if start < 0:
            continue
        depth = 0
        for i in range(start, len(s)):
            if s[i] == open_ch:
                depth += 1
            elif s[i] == close_ch:
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(s[start:i + 1])
                    except json.JSONDecodeError:
                        break
    raise ValueError("无法提取 JSON")


def repair_truncated_json(text: str) -> str:
    """finish_reason=length 时，尝试补全被截断的 JSON（补齐字符串引号与括号）。"""
    s = text.rstrip()
    # 补字符串尾引号
    if re.search(r'"[^"\\]*(?:\\.[^"\\]*)*$', s):
        s += '"'
    # 补括号
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        if s.count(open_ch) > s.count(close_ch):
            s += close_ch * (s.count(open_ch) - s.count(close_ch))
    return s
