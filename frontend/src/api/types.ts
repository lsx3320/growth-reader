// 前端类型定义（与后端 Pydantic 模型对齐）

export interface HealthInfo {
  status: string;
  llm_configured: boolean;
  model?: string;
}

export interface DocumentInfo {
  id: string;
  title: string;
  author: string;
  file_type: 'txt' | 'md' | 'pdf';
  total_chapters: number;
  total_words: number;
  prescan_status: string;
  highlight_status: string;
  created_at?: string;
  updated_at?: string;
}

export interface ChapterInfo {
  chapter_num: number;
  title: string;
  content: string;
  word_count: number;
  analysis_status?: string;
}

export interface SplitResult {
  chapters: ChapterInfo[];
  matched_mode: string;
  is_fallback: boolean;
  message: string;
}

// 逐章事实
export interface ChapterEvent {
  summary: string;
  type: string;
  location?: string | null;
  time: string;
  participants: string[];
  key_turn: boolean;
  growth_insight?: string | null;
  importance: string;
}

export interface ChapterFact {
  characters: { name: string; new_aliases: string[] }[];
  events: ChapterEvent[];
  locations: { name: string; location_type: string }[];
  relationships: { person_a: string; person_b: string; relation_type: string; is_new: boolean; evidence?: string | null }[];
  key_quote?: string | null;
}

// 人物成长
export interface Experience {
  chapter: number;
  summary: string;
  type: string;
  location?: string | null;
  time: string;
  key_turn: boolean;
  growth_insight?: string | null;
  importance: string;
}

export interface Highlight {
  title: string;
  type: string;
  chapter: number;
  time: string;
  location?: string | null;
  phase?: string | null;
  summary: string;
  importance: string;
}

export interface PersonSummary {
  name: string;
  aliases: string[];
  appearances: number[];
  experience_count: number;
  highlight_count: number;
  growth_summary?: string | null;
  first_chapter: number;
}

export interface PersonProfile {
  name: string;
  aliases: string[];
  appearances: number[];
  experiences: Experience[];
  relations: { other_person: string; relation_type: string; first_chapter: number }[];
  growth_summary?: string | null;
  stats: Record<string, unknown>;
  highlights: Highlight[];
}

// 时间线
export interface TimelineEvent {
  id: string;
  chapter: number;
  summary: string;
  type: string;
  importance: string;
  participants: string[];
  location?: string | null;
  key_turn: boolean;
}

export interface TimelineData {
  events: TimelineEvent[];
  swimlanes: Record<string, string[]>;
  highlights: Highlight[];
  persons: string[];
}

// 旅程
export interface JourneyPoint {
  location: string;
  chapter: number;
  time: string;
  experience?: string | null;
  stay_chapters: number;
}

export interface JourneyData {
  points: JourneyPoint[];
  persons: string[];
}

// 人物关系图
export interface RelationNode {
  id: string;
  name: string;
  experience_count: number;
  appearance_chapters: number;
  is_main: boolean;
}

export interface RelationEdge {
  source: string;
  target: string;
  type: string;
  first_chapter: number;
  is_main_link: boolean;
}

export interface RelationGraph {
  nodes: RelationNode[];
  edges: RelationEdge[];
  main: string;
}

// 分析任务
export interface AnalysisTask {
  id: string;
  document_id: string;
  status: string;
  chapter_start: number;
  chapter_end: number;
  current_chapter?: number;
  total_chapters?: number;
  stage?: string;
  progress?: number;
  done?: number;
  eta_seconds?: number | null;
}

export interface LlmSettings {
  base_url: string;
  model: string;
  max_tokens: number;
  api_key_masked: string;
  configured: boolean;
}
