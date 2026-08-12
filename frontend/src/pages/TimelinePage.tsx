import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Sparkles, Clock3, List, Rows3 } from 'lucide-react';
import { fetchTimeline, fetchPersons } from '@/api/client';
import type { TimelineData } from '@/api/types';
import StorylineView from '@/components/timeline/StorylineView';

const EVENT_COLORS: Record<string, string> = {
  成长: 'bg-blue-500',
  挫折: 'bg-red-500',
  转折: 'bg-amber-500',
  成就: 'bg-green-500',
  社交: 'bg-cyan-500',
  旅行: 'bg-orange-500',
  战斗: 'bg-rose-500',
  日常: 'bg-gray-400',
  关系变化: 'bg-cyan-400',
  角色登场: 'bg-purple-500',
};

export default function TimelinePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<TimelineData | null>(null);
  const [person, setPerson] = useState<string>('');
  const [persons, setPersons] = useState<string[]>([]);
  const [filterType, setFilterType] = useState<string>('');
  const [onlyTurns, setOnlyTurns] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'swim'>(searchParams.get('view') === 'swim' ? 'swim' : 'list');

  useEffect(() => {
    fetchTimeline(id, person || undefined).then(setData).catch(() => {});
  }, [id, person]);

  useEffect(() => {
    if (data?.persons) setPersons(data.persons);
    else fetchPersons(id).then((ps) => setPersons(ps.map((p) => p.name))).catch(() => {});
  }, [data, id]);

  const events = useMemo(() => {
    if (!data) return [];
    let list = data.events;
    if (filterType) list = list.filter((e) => e.type === filterType);
    if (onlyTurns) list = list.filter((e) => e.key_turn);
    return list;
  }, [data, filterType, onlyTurns]);

  const grouped = useMemo(() => {
    const map = new Map<number, typeof events>();
    for (const e of events) {
      if (!map.has(e.chapter)) map.set(e.chapter, []);
      map.get(e.chapter)!.push(e);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [events]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">成长时间线</h1>
          <p className="text-sm text-muted-foreground mt-1">按章节排列经历节点，亮点以卡片突出</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            aria-label="选择人物"
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">全部人物</option>
            {persons.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label="按类型过滤"
            className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">全部类型</option>
            {Object.keys(EVENT_COLORS).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-sm text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={onlyTurns} onChange={(e) => setOnlyTurns(e.target.checked)} className="accent-amber-500" />
            只看关键转折
          </label>
          <div className="flex items-center rounded-lg border border-border p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="列表视图"
              className={`h-7 px-2.5 grid place-items-center rounded-md text-xs ${viewMode === 'list' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('swim')}
              aria-label="泳道视图"
              className={`h-7 px-2.5 grid place-items-center rounded-md text-xs ${viewMode === 'swim' ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}
            >
              <Rows3 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 亮点卡片（选中人物或全部） */}
      {data && data.highlights.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-primary" /> 成长亮点
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.highlights.map((h, i) => (
              <button
                key={i}
                onClick={() => navigate(`/documents/${id}/reading?chapter=${h.chapter}`)}
                className="text-left rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors p-3 space-y-1.5"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{h.title}</span>
                  {h.phase && <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/15 text-primary">{h.phase}</span>}
                </div>
                <p className="text-xs text-muted-foreground leading-5">{h.summary}</p>
                <p className="text-[10px] text-muted-foreground/70 font-mono-nums">Ch.{h.chapter}{h.time !== '不详' ? ` · ${h.time}` : ''}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 时间轴：列表 / 泳道 双视图 */}
      <div className="rounded-xl border border-border bg-card p-5">
        {viewMode === 'swim' && data ? (
          <StorylineView events={events} swimlanes={data.swimlanes} docId={id} />
        ) : grouped.length === 0 ? (
          <p className="text-center py-12 text-muted-foreground text-sm">暂无事件，请先运行分析</p>
        ) : (
          <div className="relative pl-6">
            <div className="absolute left-2 top-0 bottom-0 w-px bg-border" />
            {grouped.map(([chapter, evs]) => (
              <div key={chapter} className="relative mb-5">
                <div className="absolute -left-6 top-1.5 h-3 w-3 rounded-full bg-primary border-2 border-background" />
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-mono-nums text-primary text-sm">Ch.{chapter}</span>
                  <span className="text-xs text-muted-foreground">{evs.length} 个事件</span>
                </div>
                <div className="space-y-2">
                  {evs.map((e, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => navigate(`/documents/${id}/reading?chapter=${e.chapter}`)}
                      className="flex gap-3 rounded-lg border border-border p-2.5 hover:bg-muted/20 hover:border-primary/40 transition-colors text-left w-full"
                    >
                      <span className={`h-2.5 w-2.5 rounded-full mt-1.5 shrink-0 ${EVENT_COLORS[e.type] || 'bg-gray-400'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{e.summary}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {e.type}{e.location ? ` · 📍 ${e.location}` : ''}
                          {e.key_turn && <span className="ml-2 text-amber-400">★ 关键转折</span>}
                          {e.participants.length > 0 && <span className="ml-2">· {e.participants.join('、')}</span>}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
