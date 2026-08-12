// API 客户端
import type {
  HealthInfo,
  DocumentInfo,
  ChapterInfo,
  SplitResult,
  PersonSummary,
  PersonProfile,
  TimelineData,
  JourneyData,
  AnalysisTask,
  LlmSettings,
  RelationGraph,
} from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      detail = j.detail || j.error || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const fetchHealth = () => request<HealthInfo>('/api/health');
export const fetchLlmSettings = () => request<LlmSettings>('/api/settings/llm');

export const uploadDocument = async (file: File, onProgress?: (pct: number) => void): Promise<{ document: DocumentInfo; split: SplitResult }> => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/documents/upload');
    const fd = new FormData();
    fd.append('file', file);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText);
        if (xhr.status >= 400) reject(new Error(j.detail || j.error || `HTTP ${xhr.status}`));
        else resolve(j);
      } catch (e) {
        reject(e);
      }
    };
    xhr.onerror = () => reject(new Error('上传失败'));
    xhr.send(fd);
  });
};

export const fetchDocuments = () => request<DocumentInfo[]>('/api/documents');
export const deleteDocument = (id: string) =>
  request<{ ok: boolean }>(`/api/documents/${id}`, { method: 'DELETE' });

export const reSlice = (id: string, payload: { mode?: string; custom_regex?: string; points?: number[] }) =>
  request<SplitResult>(`/api/documents/${id}/re-slice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const inferPattern = (id: string, titles: string[]) =>
  request<{ pattern: string; mode: string }>(`/api/documents/${id}/infer-pattern`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titles }),
  });

export const fetchRawText = (id: string) => request<{ text: string }>(`/api/documents/${id}/raw-text`);

export const confirmDocument = (id: string) =>
  request<{ ok: boolean }>(`/api/documents/${id}/confirm`, { method: 'POST' });

export const fetchChapters = (id: string) => request<ChapterInfo[]>(`/api/documents/${id}/chapters`);
export const fetchChapter = (id: string, n: number) =>
  request<{ chapter: ChapterInfo; entities: { name: string; type: string }[] }>(`/api/documents/${id}/chapters/${n}`);

export const startAnalysis = (id: string, payload: { chapter_start?: number; chapter_end?: number; force?: boolean }) =>
  request<AnalysisTask>(`/api/documents/${id}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const fetchTask = (taskId: string) => request<AnalysisTask>(`/api/analysis/${taskId}`);

export const fetchEstimate = (id: string) =>
  request<{ total_chapters: number; done: number; remaining: number; estimated_cost_cny: number }>(
    `/api/documents/${id}/analyze/estimate`
  );

export const retryFailed = (id: string) =>
  request<AnalysisTask>(`/api/documents/${id}/analyze/retry-failed`, { method: 'POST' });

export const runHighlights = (id: string) =>
  request<{ status: string; total: number; done: number; current_person?: string | null; highlights: number }>(
    `/api/documents/${id}/analyze/highlights`,
    { method: 'POST' }
  );

export const fetchHighlightsStatus = (id: string) =>
  request<{ status: string; total: number; done: number; current_person?: string | null; highlights: number }>(
    `/api/documents/${id}/analyze/highlights/status`
  );

export const fetchPersons = (id: string) => request<PersonSummary[]>(`/api/documents/${id}/persons`);
export const fetchPersonProfile = (id: string, name: string) =>
  request<PersonProfile>(`/api/documents/${id}/persons/${encodeURIComponent(name)}`);

export const fetchTimeline = (id: string, person?: string) =>
  request<TimelineData>(`/api/documents/${id}/timeline${person ? `?person=${encodeURIComponent(person)}` : ''}`);

export const fetchJourney = (id: string, person?: string) =>
  request<JourneyData>(`/api/documents/${id}/journey${person ? `?person=${encodeURIComponent(person)}` : ''}`);

export const fetchRelations = (id: string, focus?: string, maxNodes = 40) =>
  request<RelationGraph>(
    `/api/documents/${id}/relations${focus ? `?focus=${encodeURIComponent(focus)}` : `?max_nodes=${maxNodes}`}`
  );

export const saveLlmSettings = (payload: { api_key?: string; base_url?: string; model?: string; max_tokens?: number }) =>
  request<LlmSettings>(`/api/settings/llm`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const testLlm = () => request<{ ok: boolean; reply?: string; error?: string }>(`/api/settings/llm/test`);
