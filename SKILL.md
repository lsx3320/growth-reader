---
name: growth-reader-analysis
description: "人物成长分析可视化工具（成长志）的完整分析流程：上传电子档→切片→逐章 LLM 成长总结→跨章聚合→成长亮点识别→时间线/旅程可视化。当用户需要把一份章节化的人物传记/资料转化为成长图谱时使用。"
---

# 成长志 · 人物成长分析流程

## 1. 这是什么 / 输入要求

- **输入**：按章节叙述的人物传记/成长资料（TXT / Markdown / PDF）。
- **输出**：成长时间线 + 亮点卡片 + 旅程路线图 + 人物成长档案。
- **不做**：全功能小说分析（图谱/百科/问答/世界观）。

## 2. 完整分析流程（6 个阶段）

### Stage 0 导入与切片
- 目的：把原始文档切成结构清晰、可逐章分析的章节。
- 输入：TXT/MD 文本，或 MinerU 转出的 Markdown。
- 处理：7 种正则模式评分择优 → 回退（分页 / 启发式标题 / 固定字数 8000）→ 后处理（相邻重复章去重 / 超长章再分）。
- 约束：传记散文式不强判整篇 1 章。
- 质量门：chapters ≥ 1；无超 50k 字章；用户确认后落库。

### Stage 1 实体预扫描（可选但推荐）
- 目的：产出人物/地点/组织词典，提升逐章提取与阅读高亮质量。
- 处理：jieba + n-gram + 对话归属 + 命名句式 + 后缀六路 → LLM 分类（person/location/org + 别名组 + 拒绝词）。
- 约束：naming 来源无条件保留；候选上限 500；别名组只保留候选集内成员。

### Stage 2 逐章 LLM 成长总结
- 目的：每章输出结构化 ChapterFact（人物 / 事件含时间地点类型 / 关键转折 / 成长洞察 / 关系变化 / 金句）。
- 处理：前序上下文摘要 + 实体词典注入 → 单次调用严格 JSON → Pydantic 校验 + 字段归一 → 泛称过滤 → 落库。
- 约束：禁止编造；人名地名一字不差；长章分段；瞬态错误退避重试。
- 质量门：每章 fact_json 可解析；analysis_status 可见。

### Stage 3 人物成长聚合
- 目的：把跨章经历汇聚为每个人物的 PersonProfile（扁平 experiences 数组 + 关系 + 统计）。
- 处理：读取侧即时聚合 chapter_facts，别名解析到规范名。

### Stage 4 成长亮点识别
- 目的：为选中人物识别 5~12 个成长"亮点"节点（阶段转变/成就/低谷/抉择/转折）。
- 处理：逐人物一次 LLM → 硬校验（chapter 必须属于该人物出现章；summary 回指原文）→ 用户覆盖可编辑。
- 质量门：所有 highlight.chapter ∈ 人物出现章集合；可按需重跑而不丢用户覆盖。

### Stage 5 可视化数据
- 目的：产出时间线事件 + 泳道 + 亮点卡片，以及旅程轨迹点（布局在前端）。

## 3. 前端对应页面

| 阶段 | 页面 |
|---|---|
| Stage 0 | `/documents/:id/slice` 切片调整 |
| Stage 1-2 | `/documents/:id/analysis` 分析任务 |
| Stage 3 | `/documents/:id/persons` 人物成长 |
| Stage 4 | `/documents/:id/timeline` 成长时间线（亮点卡片） |
| Stage 5 | `/documents/:id/timeline` + `/documents/:id/journey` 旅程地图 |
| 阅读 | `/documents/:id/reading` 实体高亮阅读 |

## 4. 失败处理与降级

- MinerU 未装 → PDF 上传返回安装指引，TXT/MD 不受影响。
- LLM 超时/限流 → 指数退避重试；任务可暂停/恢复/取消。
- 切片失败 → 回退链 + 用户手动断点 + 固定字数保底。
- 亮点章节校验不过 → 丢弃该条并计数提示。

## 5. 参考实现映射

| 管线文件 | 阶段 |
|---|---|
| `backend/src/utils/chapter_splitter.py` | Stage 0 |
| `backend/src/extraction/entity_pre_scanner.py` | Stage 1 |
| `backend/src/extraction/chapter_fact_extractor.py` + `prompts/extraction_system.txt` | Stage 2 |
| `backend/src/services/person_service.py` | Stage 3 |
| `backend/src/extraction/growth_highlighter.py` + `prompts/highlight_system.txt` | Stage 4 |
| `backend/src/services/timeline_service.py` / `journey_service.py` | Stage 5 |
