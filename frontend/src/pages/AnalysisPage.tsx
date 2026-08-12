import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Play, Pause, RotateCcw, Sparkles, RefreshCw, Users, Clock3, CheckCircle2 } from 'lucide-react';
import { startAnalysis, fetchTask, fetchChapters, fetchEstimate, retryFailed, runHighlights, fetchHighlightsStatus } from '@/api/client';
import type { AnalysisTask, ChapterInfo } from '@/api/types';

type ChapterStatus = Record<number, string>;

const fmtEta = (sec: number) => {
  if (!sec || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`;
};

export default function AnalysisPage() {
  const { id = '' } = useParams();
  const [chapters, setChapters] = useState<ChapterInfo[]>([]);
  const [statuses, setStatuses] = useState<ChapterStatus>({});
  const [task, setTask] = useState<AnalysisTask | null>(null);
  const [estimate, setEstimate] = useState<{ remaining: number; estimated_cost_cny: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [highlighting, setHighlighting] = useState(false);
  const [hlStatus, setHlStatus] = useState<{ status: string; done: number; total: number; highlights: number; current_person?: string | null } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hlPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadChapters = () =>
    fetchChapters(id)
      .then((chs) => {
        setChapters(chs);
        const st: ChapterStatus = {};
        chs.forEach((c) => {
          if (c.analysis_status) st[c.chapter_num] = c.analysis_status;
        });
        setStatuses(st);
        return st;
      })
      .catch(() => ({}));

  // 进入页面：加载章节 + 预估；若完全未分析则自动开始
  useEffect(() => {
    loadChapters().then((st) => {
      const done = Object.values(st).filter((s) => s === 'success').length;
      fetchEstimate(id).then(setEstimate).catch(() => {});
      if (done === 0 && Object.keys(st).length > 0) {
        startAnalysis(id, {})
          .then(setTask)
          .catch(() => {});
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // 轮询任务状态
  useEffect(() => {
    if (!task || ['completed', 'cancelled', 'failed'].includes(task.status)) return;
    pollRef.current = setInterval(async () => {
      try {
        const t = await fetchTask(task.id);
        setTask(t);
        if (['completed', 'cancelled', 'failed'].includes(t.status) && pollRef.current) clearInterval(pollRef.current);
        loadChapters();
      } catch {
        /* ignore */
      }
    }, 1500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [task?.id, task?.status]);

  // 亮点状态轮询
  useEffect(() => {
    if (!highlighting) return;
    hlPollRef.current = setInterval(async () => {
      try {
        const s = await fetchHighlightsStatus(id);
        setHlStatus(s);
        if (s.status === 'completed' || s.status === 'failed' || s.status === 'cancelled') {
          setHighlighting(false);
          if (hlPollRef.current) clearInterval(hlPollRef.current);
          loadChapters();
        }
      } catch {
        /* ignore */
      }
    }, 1500);
    return () => {
      if (hlPollRef.current) clearInterval(hlPollRef.current);
    };
  }, [highlighting, id]);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      setTask(await startAnalysis(id, {}));
    } catch (e) {
      setError(e instanceof Error ? e.message : '启动失败');
    } finally {
      setBusy(false);
    }
  };

  const doRetryFailed = async () => {
    setBusy(true);
    setError('');
    try {
      setTask(await retryFailed(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : '无失败章节');
    } finally {
      setBusy(false);
    }
  };

  const doHighlights = async () => {
    setError('');
    try {
      setHlStatus(await runHighlights(id));
      setHighlighting(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '亮点生成失败');
    }
  };

  const action = async (action: string) => {
    if (!task) return;
    setError('');
    try {
      await fetch(`/api/analysis/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      setTask(await fetchTask(task.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    }
  };

  const successCount = Object.values(statuses).filter((s) => s === 'success').length;
  const failedCount = Object.values(statuses).filter((s) => s === 'failed').length;
  const running = task?.status === 'running';
  const completed = task?.status === 'completed' || (successCount === chapters.length && chapters.length > 0 && !running);
  const pct = task?.total_chapters ? Math.round(((task.done ?? 0) / task.total_chapters) * 100) : chapters.length ? Math.round((successCount / chapters.length) * 100) : 0;
  const stageLabel = task?.stage === 'retry' ? '重试失败章' : task?.stage === 'extract' ? '逐章成长总结' : '等待中';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">分析任务</h1>
        <p className="text-sm text-muted-foreground mt-1">逐章 LLM 成长总结 → 人物聚合 → 成长亮点识别</p>
      </div>

      {/* 分析状态卡片 */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* 环形进度 */}
            <div className="relative h-16 w-16 shrink-0">
              <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
                <circle cx="32" cy="32" r="28" fill="none" stroke="hsl(var(--muted))" strokeWidth="6" />
                <circle
                  cx="32" cy="32" r="28" fill="none"
                  stroke={completed ? '#4ade80' : '#F5A623'}
                  strokeWidth="6" strokeLinecap="round"
                  strokeDasharray={`${pct * 1.76} 176`}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute inset-0 grid place-items-center font-mono-nums text-sm">{pct}%</span>
            </div>
            <div className="space-y-1">
              {completed ? (
                <p className="flex items-center gap-2 text-green-400 font-medium">
                  <CheckCircle2 className="h-4 w-4" /> 分析完成 · {successCount}/{chapters.length} 章成功
                </p>
              ) : running ? (
                <p className="text-sm">
                  <span className="text-amber-400">{stageLabel}中…</span>
                  <span className="text-muted-foreground font-mono-nums"> Ch.{task?.current_chapter ?? 0}</span>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  待分析 · 已成功 {successCount}/{chapters.length} 章
                </p>
              )}
              {running && task?.eta_seconds ? (
                <p className="text-xs text-muted-foreground">预计还需 <span className="font-mono-nums text-primary">{fmtEta(task.eta_seconds)}</span></p>
              ) : estimate && estimate.remaining > 0 ? (
                <p className="text-xs text-muted-foreground">
                  剩余 {estimate.remaining} 章 · 预估成本 <span className="font-mono-nums text-primary">¥{estimate.estimated_cost_cny.toFixed(2)}</span>
                </p>
              ) : null}
              {failedCount > 0 && <p className="text-xs text-destructive">有 {failedCount} 章分析失败，可重试</p>}
            </div>
          </div>

          <div className="flex gap-2">
            {!running && !completed ? (
              <button type="button" onClick={run} disabled={busy || chapters.length === 0} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-accent disabled:opacity-50">
                <Play className="h-3.5 w-3.5" /> 开始分析
              </button>
            ) : running ? (
              <button type="button" onClick={() => action('pause')} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-border text-sm hover:border-primary/40">
                <Pause className="h-3.5 w-3.5" /> 暂停
              </button>
            ) : null}
            {task?.status === 'paused' && (
              <button type="button" onClick={() => action('resume')} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-border text-sm hover:border-primary/40">
                <Play className="h-3.5 w-3.5" /> 恢复
              </button>
            )}
            {task?.status === 'paused' && (
              <button type="button" onClick={() => action('cancel')} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-destructive/40 text-destructive text-sm hover:bg-destructive/10">
                <RotateCcw className="h-3.5 w-3.5" /> 取消
              </button>
            )}
            {failedCount > 0 && (
              <button type="button" onClick={doRetryFailed} disabled={busy || running} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-amber-500/40 text-amber-400 text-sm hover:bg-amber-500/10 disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> 重试失败
              </button>
            )}
          </div>
        </div>

        {/* 完成引导 */}
        {completed && (
          <div className="flex flex-wrap gap-3 border-t border-border pt-4">
            <Link to={`/documents/${id}/persons`} className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full bg-primary/15 text-primary hover:bg-primary/25">
              <Users className="h-3.5 w-3.5" /> 查看人物成长
            </Link>
            <Link to={`/documents/${id}/timeline`} className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground">
              <Clock3 className="h-3.5 w-3.5" /> 查看成长时间线
            </Link>
            <Link to={`/documents/${id}/journey`} className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground">
              旅程地图
            </Link>
            <Link to={`/documents/${id}/reading`} className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-full border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground">
              开始阅读
            </Link>
          </div>
        )}
      </div>

      {/* 亮点识别 */}
      <div className="rounded-xl border border-border bg-card p-5 flex items-center justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-primary" /> 成长亮点识别
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            为经历较多的主要人物（≥10 经历）识别 5-12 个成长亮点节点（阶段转变/成就/挫折/抉择/转折）
          </p>
          {hlStatus && (hlStatus.status === 'running' || highlighting) && (
            <p className="text-xs text-amber-400 mt-1 font-mono-nums">
              生成中… {hlStatus.done}/{hlStatus.total} 人 · 当前 {hlStatus.current_person || ''} · 已得 {hlStatus.highlights} 亮点
            </p>
          )}
          {hlStatus?.status === 'completed' && !highlighting && (
            <p className="text-xs text-green-400 mt-1">✅ 已完成，共 {hlStatus.highlights} 个亮点</p>
          )}
        </div>
        <button
          type="button"
          onClick={doHighlights}
          disabled={highlighting || successCount === 0}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary/15 text-primary text-sm font-medium hover:bg-primary/25 disabled:opacity-50"
        >
          <Sparkles className={`h-3.5 w-3.5 ${highlighting ? 'animate-pulse' : ''}`} />
          {highlighting ? '生成中…' : '生成亮点'}
        </button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* 每章状态 */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border flex items-center justify-between">
          <span className="text-sm font-medium">章节进度</span>
          <span className="text-xs text-muted-foreground">绿=完成 · 黄=分析中 · 红=失败 · 灰=待分析</span>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-10 gap-2 p-4 max-h-72 overflow-y-auto">
          {chapters.map((ch) => {
            const st = statuses[ch.chapter_num] || 'pending';
            const color = st === 'success' ? 'bg-green-500/80' : st === 'running' ? 'bg-amber-400/80 animate-pulse' : st === 'failed' ? 'bg-red-500/80' : 'bg-muted';
            return (
              <div key={ch.chapter_num} className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1.5" title={`Ch.${ch.chapter_num} ${ch.title}`}>
                <span className={`h-2 w-2 rounded-full shrink-0 ${color}`} />
                <span className="text-xs font-mono-nums text-muted-foreground truncate">Ch.{ch.chapter_num}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
