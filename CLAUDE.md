# CLAUDE.md — 成长志项目约定

## 技术栈
- 后端：Python FastAPI + aiosqlite（SQLite），位于 `backend/src/`，依赖用 venv `backend/.venv`
- 前端：React 19 + TypeScript + Vite + Tailwind v4，位于 `frontend/src/`
- LLM：DeepSeek（OpenAI 兼容），key 解析在 `backend/src/infra/secret_store.py`

## 目录结构
- `backend/src/api/routes/` — FastAPI 路由
- `backend/src/db/` — SQLite store（document/fact/...）
- `backend/src/extraction/` — LLM 提取、预扫描、亮点识别、prompts
- `backend/src/services/` — 分析编排、聚合、可视化数据
- `backend/src/utils/` — 章节切分、文本处理、MinerU
- `frontend/src/pages/` — 8 个页面
- `frontend/src/components/` — 阅读/时间线/旅程/分析组件
- `frontend/src/stores/` — Zustand

## 运行
```bash
# 后端（端口 8010，8000 被占用）
cd backend && .venv/bin/uvicorn src.main:app --port 8010 --reload
# 前端（端口 5173，代理 /api /ws → :8010）
cd frontend && npm run dev
```
> vite.config.ts 里代理目标是 8010，若改端口需同步。

## 变更分级
- **L1 小改**（文案/样式/单文件）：直接改。
- **L2 功能**（新 API/组件）：跑 `pytest` 与 `npx tsc -b` 再交付。
- **L3 架构**（数据模型/分析管线）：先读 SKILL.md 的 6 阶段流程，改后跑 `verify_pipeline.py`。

## 分析管线关键文件（变更需回归）
- `utils/chapter_splitter.py`（切片）→ 跑 `pytest tests/test_chapter_splitter.py`
- `extraction/growth_highlighter.py`（亮点硬校验）→ 跑 `pytest tests/test_growth_highlighter.py`
- `services/person_service.py`（聚合）→ 跑 `pytest tests/test_person_aggregator.py`

## 单一实现原则
- 实体高亮颜色只定义在 `frontend/src/lib/entityHighlight.tsx`
- 事件构造只定义在 `services/timeline_service.py`
- 别名解析逻辑只定义在 `services/person_service.py`
