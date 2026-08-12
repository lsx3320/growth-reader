import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, RefreshCw, Scissors, Wand2 } from 'lucide-react';
import { reSlice, confirmDocument, fetchChapters, inferPattern, fetchRawText } from '@/api/client';
import type { SplitResult } from '@/api/types';

const MODES = ['auto', 'chapter_zh', 'section_zh', 'cn_numbered', 'numbered', 'chapter_en', 'markdown', 'fixed'];

export default function SlicePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [split, setSplit] = useState<SplitResult | null>(null);
  const [savedChapters, setSavedChapters] = useState<number>(0);
  const [mode, setMode] = useState('auto');
  const [customRegex, setCustomRegex] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rawText, setRawText] = useState('');
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [showBreakpoints, setShowBreakpoints] = useState(false);

  useEffect(() => {
    setBusy(true);
    reSlice(id, { mode: 'auto' })
      .then(setSplit)
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
    fetchChapters(id).then((chs) => setSavedChapters(chs.length)).catch(() => {});
    fetchRawText(id).then((r) => setRawText(r.text)).catch(() => {});
  }, [id]);

  // 行 → 字符偏移
  const lines = useMemo(() => rawText.split('\n'), [rawText]);
  const lineOffsets = useMemo(() => {
    const offsets: number[] = [];
    let pos = 0;
    lines.forEach((l, i) => {
      offsets[i] = pos;
      pos += l.length + 1;
    });
    return offsets;
  }, [lines, rawText]);

  const toggleBreakpoint = (lineIdx: number) => {
    setBreakpoints((prev) => {
      const off = lineOffsets[lineIdx];
      return prev.includes(off) ? prev.filter((o) => o !== off) : [...prev, off];
    });
  };

  const apply = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await reSlice(id, { mode, custom_regex: customRegex || undefined, points: showBreakpoints && breakpoints.length >= 2 ? breakpoints : undefined });
      setSplit(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : '切片失败');
    } finally {
      setBusy(false);
    }
  };

  const doInfer = async () => {
    setBusy(true);
    setError('');
    try {
      const titles = breakpoints.map((off) => {
        const lineIdx = lineOffsets.indexOf(off);
        return lines[lineIdx]?.trim() || '';
      }).filter(Boolean);
      const r = await inferPattern(id, titles);
      setCustomRegex(r.pattern);
      setMode(r.mode);
      const result = await reSlice(id, { mode: r.mode, custom_regex: r.pattern });
      setSplit(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : '推断失败');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await confirmDocument(id);
      navigate(`/documents/${id}/analysis`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '确认失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">切片调整</h1>
        <p className="text-sm text-muted-foreground mt-1">
          当前已切片 {split?.chapters.length ?? 0} 章
          {savedChapters > 0 ? `（已确认 ${savedChapters} 章落库）` : '（尚未落库）'}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">切片模式</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            aria-label="切片模式"
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
          >
            {MODES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 flex-1 min-w-64">
          <label className="text-xs text-muted-foreground">自定义正则（可选）</label>
          <input
            value={customRegex}
            onChange={(e) => setCustomRegex(e.target.value)}
            placeholder="如 ^第.+?[章回节].*$"
            className="h-9 w-full rounded-lg border border-input bg-card px-3 font-mono-nums text-sm"
          />
        </div>
        <button type="button" onClick={apply} disabled={busy} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-accent disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> 重新切片
        </button>
        <button
          type="button"
          onClick={() => setShowBreakpoints((v) => !v)}
          disabled={!rawText}
          className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border text-sm ${showBreakpoints ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-primary/40'}`}
        >
          <Scissors className="h-3.5 w-3.5" /> 手动断点{breakpoints.length >= 2 ? `（${breakpoints.length}）` : ''}
        </button>
        <button type="button" onClick={confirm} disabled={busy || !split?.chapters.length} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-primary text-primary text-sm font-medium hover:bg-primary/10 disabled:opacity-50">
          <Check className="h-3.5 w-3.5" /> 确认并进入分析
        </button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* 手动断点面板：点击行标记章节断点 */}
      {showBreakpoints && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">点击正文行标记章节起始点（至少 2 个）</p>
            <div className="flex gap-2">
              <button type="button" onClick={doInfer} disabled={busy || breakpoints.length < 2} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-primary/40 text-primary text-xs hover:bg-primary/10 disabled:opacity-40">
                <Wand2 className="h-3.5 w-3.5" /> 从断点推断正则
              </button>
              <button type="button" onClick={() => setBreakpoints([])} className="h-8 px-3 rounded-lg border border-border text-xs text-muted-foreground hover:border-primary/40">清空</button>
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto rounded-lg border border-border p-2 font-mono-nums text-xs leading-6">
            {lines.map((line, i) => {
              const marked = breakpoints.includes(lineOffsets[i]);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleBreakpoint(i)}
                  className={`block w-full text-left px-2 py-0.5 rounded transition-colors ${marked ? 'bg-primary/15 text-primary font-medium' : 'hover:bg-muted/40 text-muted-foreground'}`}
                >
                  <span className="mr-2 text-[10px] opacity-50">{i + 1}</span>
                  {line || ' '}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {split && (
        <div className="text-xs text-muted-foreground">
          匹配模式：<code className="text-primary font-mono-nums">{split.matched_mode}</code>
          {split.is_fallback && <span className="ml-2 text-amber-400">（回退模式，可能不够精确）</span>}
          {' '}· {split.message}
        </div>
      )}

      <div className="space-y-2">
        {split?.chapters.map((ch, i) => (
          <details key={i} className="rounded-lg border border-border bg-card/60">
            <summary className="flex items-center gap-2 px-4 py-2.5 cursor-pointer hover:bg-muted/30">
              <span className="font-mono-nums text-primary text-sm w-14 shrink-0">Ch.{ch.chapter_num}</span>
              <span className="text-sm truncate">{ch.title}</span>
              <span className="text-xs text-muted-foreground font-mono-nums ml-auto">{ch.word_count} 字</span>
            </summary>
            <pre className="px-4 pb-4 text-xs text-muted-foreground whitespace-pre-wrap max-h-60 overflow-y-auto border-t border-border pt-3">
              {ch.content.slice(0, 1500)}
              {ch.content.length > 1500 ? '\n…（内容截断）' : ''}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}
