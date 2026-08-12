# 成长志 · Growth Reader

> AI 人物成长分析可视化工具 —— 上传电子档，AI 提炼人物成长历程，用**时间线、亮点、旅程、关系图**可视化呈现。

把一本按章节叙述的人物传记 / 资料，通过「切片 → 逐章 LLM 成长总结 → 跨章聚合 → 成长亮点识别」转化为**人物成长图谱**。参考 [AI-Reader-V2](https://github.com/mouseart2025/AI-Reader-V2) 的技术亮点，聚焦"人物成长可视化"。

## ✨ 功能亮点

| 模块 | 能力 |
|---|---|
| 📄 **电子档导入** | TXT / Markdown / PDF（自动转换），智能切片（7 种正则评分择优 + 回退链 + 手动断点） |
| 🧠 **逐章成长总结** | DeepSeek 逐章提取人物、事件（含时间/地点/类型/关键转折/成长洞察/关系/金句） |
| 👤 **人物成长档案** | 跨章聚合经历、别名解析、**传记式总评** |
| ✨ **成长亮点识别** | LLM 识别 5–12 个亮点节点（阶段转变/成就/挫折/抉择/转折），**防幻觉硬校验** |
| 🕸️ **人物关系图** | 主角居中的关系网络，悬停看关系、拖动节点、点击看档案 |
| ⏳ **成长时间线** | 事件列表 + **泳道视图**（X=章节 Y=人物）+ 亮点卡片 |
| 🗺️ **旅程地图** | 人物地点轨迹 + 回放动画 + 起终点标注 |
| 📖 **电子书质感阅读** | 纸白/护眼/夜间主题、沉浸模式、字号/行距/字体调节、实体高亮 |

## 📸 界面预览

| 成长时间线 + 亮点 | 旅程地图 | 人物成长档案 |
|---|---|---|
| ![时间线](docs/screenshots/timeline-book.png) | ![旅程](docs/screenshots/journey-book.png) | ![人物](docs/screenshots/persons.png) |

| 工作台 | 电子书阅读器 |
|---|---|
| ![工作台](docs/screenshots/dashboard.png) | ![阅读](docs/screenshots/reading.png) |

## 🚀 快速开始

```bash
# 1) 后端依赖（本机 Python 3.9+；pip 下载慢可换镜像 -i https://pypi.tuna.tsinghua.edu.cn/simple）
python3 -m pip install fastapi "uvicorn[standard]" aiosqlite httpx pydantic \
  pydantic-settings python-dotenv jieba python-multipart pymupdf4llm pytest

# 2) 前端依赖
cd frontend && npm install

# 3) 一键启动（后端 8010 + 前端 5173）
bash scripts/dev.sh
```

打开 **http://localhost:5173** 即可。

- **LLM key**：自动读取 环境变量 → `~/.claude/settings.json` → 设置页手填（DeepSeek，OpenAI 兼容）
- **数据**：存于 `~/.growth-reader/data.db`
- **PDF**：文本层 PDF 直接支持（pymupdf4llm）；扫描件需 [MinerU](https://github.com/opendatalab/MinerU)（`bash tools/install_mineru.sh`）

## 🛠️ 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS 4 + Zustand |
| 后端 | Python FastAPI + aiosqlite（SQLite）|
| LLM | DeepSeek（OpenAI 兼容，`json_object` 模式）|
| 文本处理 | jieba 分词（预扫描）、pymupdf4llm（PDF）|

## 📁 目录结构

```
growth-reader/
├── backend/           FastAPI + SQLite + LLM 分析管线
│   ├── src/
│   │   ├── api/routes/   文档/分析/人物/时间线/旅程/关系 API
│   │   ├── db/           SQLite（chapter_facts 单表存 JSON，读取侧即时聚合）
│   │   ├── extraction/   逐章提取、成长亮点识别、prompts
│   │   ├── services/     分析编排、人物聚合、可视化数据
│   │   └── utils/        章节切分、PDF 转换
│   └── tests/            pytest 单元测试
├── frontend/          React 工作台（9 页面）
├── tools/             MinerU 安装、环境自检
├── scripts/           一键启动、端到端验证
└── SKILL.md           完整分析流程（6 阶段）
```

## 🔄 分析流程（详见 [SKILL.md](SKILL.md)）

```
导入 → 切片（7 正则评分 + 回退链 + 手动断点）
  → 逐章 LLM 成长总结（前序上下文注入）
  → 人物聚合（跨章经历 + 别名 + 总评）
  → 成长亮点识别（防幻觉硬校验）
  → 可视化数据（时间线/旅程/关系图）
```

## 🧪 测试与验证

```bash
cd backend && python3 -m pytest tests/ -q          # 10 个单元测试
python3 scripts/verify_pipeline.py                 # 端到端冒烟（上传→切片→分析→亮点→可视化）
```

## ⚖️ License

MIT License
