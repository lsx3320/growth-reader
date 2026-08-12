# SQLite 初始化与连接（aiosqlite + WAL）。chapter_facts 单表存整份 JSON，读取侧即时聚合。
from typing import Optional
import aiosqlite
from ..infra.config import DB_PATH

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT DEFAULT '',
  file_type TEXT NOT NULL,                 -- txt / md / pdf
  file_hash TEXT,
  source_text TEXT NOT NULL,               -- 归一化后的正文
  split_mode TEXT DEFAULT 'auto',
  total_chapters INTEGER DEFAULT 0,
  total_words INTEGER DEFAULT 0,
  prescan_status TEXT DEFAULT 'pending',   -- pending/running/completed/failed
  highlight_status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chapters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chapter_num INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  word_count INTEGER DEFAULT 0,
  analysis_status TEXT DEFAULT 'pending',  -- pending/success/failed/skipped
  analysis_error TEXT,
  analysis_error_type TEXT,
  is_excluded INTEGER DEFAULT 0,
  UNIQUE(document_id, chapter_num)
);

CREATE TABLE IF NOT EXISTS chapter_facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  fact_json TEXT NOT NULL,                 -- 整份 ChapterFact JSON
  llm_model TEXT,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  extracted_at TEXT DEFAULT (datetime('now')),
  UNIQUE(document_id, chapter_id)
);

CREATE TABLE IF NOT EXISTS entity_dictionary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  entity_type TEXT NOT NULL,               -- person / location / org
  frequency INTEGER DEFAULT 0,
  confidence TEXT DEFAULT 'medium',
  aliases TEXT DEFAULT '[]',
  source TEXT NOT NULL,
  sample_context TEXT,
  UNIQUE(document_id, name)
);

CREATE TABLE IF NOT EXISTS analysis_tasks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'pending',           -- pending/running/paused/cancelled/completed/failed
  chapter_start INTEGER NOT NULL,
  chapter_end INTEGER NOT NULL,
  current_chapter INTEGER,
  timing_summary TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS person_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  profile_json TEXT NOT NULL,
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(document_id, name)
);

CREATE TABLE IF NOT EXISTS growth_highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  person TEXT NOT NULL,
  highlights_json TEXT NOT NULL,
  UNIQUE(document_id, person)
);

CREATE TABLE IF NOT EXISTS person_summaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  person TEXT NOT NULL,
  summary TEXT NOT NULL,
  UNIQUE(document_id, person)
);

CREATE TABLE IF NOT EXISTS entity_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  override_type TEXT NOT NULL,             -- alias_merge / highlight_edit / reject
  override_key TEXT NOT NULL,
  override_json TEXT NOT NULL,
  UNIQUE(document_id, override_type, override_key)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chapters_doc ON chapters(document_id, chapter_num);
CREATE INDEX IF NOT EXISTS idx_facts_doc ON chapter_facts(document_id);
CREATE INDEX IF NOT EXISTS idx_dict_doc ON entity_dictionary(document_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_tasks_doc ON analysis_tasks(document_id, status);
"""


async def init_db():
    db = await aiosqlite.connect(DB_PATH)
    try:
        db.row_factory = aiosqlite.Row
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("PRAGMA foreign_keys=ON")
        await db.executescript(_SCHEMA_SQL)
        await db.commit()
    finally:
        await db.close()


async def get_connection() -> aiosqlite.Connection:
    db = await aiosqlite.connect(DB_PATH)
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA foreign_keys=ON")
    return db


async def fetch_one(db: aiosqlite.Connection, sql: str, params=()) -> Optional[dict]:
    """aiosqlite 无 execute_fetchone，用它取首行。"""
    rows = await db.execute_fetchall(sql, params)
    return rows[0] if rows else None
