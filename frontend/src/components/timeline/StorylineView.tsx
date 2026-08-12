// 故事线泳道图：X=章节，Y=人物。事件点按类型着色、按重要度定半径；交汇点用虚线连接。
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { TimelineEvent } from '@/api/types';

const W = 1000;
const LABEL_W = 90;
const LANE_H = 44;
const MAX_LANES = 10;

const EVENT_COLORS: Record<string, string> = {
  成长: '#3b82f6', 挫折: '#ef4444', 转折: '#f59e0b', 成就: '#10b981',
  社交: '#06b6d4', 旅行: '#f97316', 战斗: '#f43f5e', 日常: '#6b7280',
  关系变化: '#06b6d4', 角色登场: '#8b5cf6',
};

function importanceRadius(imp: string): number {
  if (imp === 'high') return 7;
  if (imp === 'medium') return 5;
  return 3.5;
}

export default function StorylineView({
  events,
  swimlanes,
  docId,
}: {
  events: TimelineEvent[];
  swimlanes: Record<string, string[]>;
  docId: string;
}) {
  const navigate = useNavigate();
  const [zoom, setZoom] = useState(1);
  const [hoverPerson, setHoverPerson] = useState<string | null>(null);

  // 选主要人物泳道
  const lanes = useMemo(() => {
    const persons = Object.entries(swimlanes)
      .map(([name, ids]) => ({ name, count: ids.length }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_LANES);
    return persons;
  }, [swimlanes]);

  // 章节范围
  const chapters = useMemo(() => {
    const set = new Set(events.map((e) => e.chapter));
    return Array.from(set).sort((a, b) => a - b);
  }, [events]);

  const minCh = chapters[0] ?? 1;
  const maxCh = chapters[chapters.length - 1] ?? minCh;
  const contentW = W - LABEL_W - 20;
  const xOf = (ch: number) => LABEL_W + ((ch - minCh) / Math.max(maxCh - minCh, 1)) * contentW * zoom;
  const height = lanes.length * LANE_H + 40;

  // 事件 → 人物泳道 y
  const laneIndex = useMemo(() => new Map(lanes.map((l, i) => [l.name, i])), [lanes]);
  const yOf = (i: number) => 30 + i * LANE_H + LANE_H / 2;

  // 交汇线：事件有 ≥2 个选中人物参与
  const convergences = useMemo(() => {
    const out: { chapter: number; persons: string[]; x: number }[] = [];
    events.forEach((e) => {
      const involved = e.participants.filter((p) => laneIndex.has(p));
      if (involved.length >= 2) {
        const first = involved[0];
        const idx = laneIndex.get(first)!;
        const x = xOf(e.chapter);
        out.push({ chapter: e.chapter, persons: involved, x });
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, laneIndex, zoom]);

  // 每人事件
  const personEvents = useMemo(() => {
    const map: Record<string, TimelineEvent[]> = {};
    events.forEach((e) => {
      e.participants.forEach((p) => {
        if (laneIndex.has(p)) {
          map[p] = map[p] || [];
          map[p].push(e);
        }
      });
    });
    return map;
  }, [events, laneIndex]);

  return (
    <div className="overflow-x-auto">
      <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground">
        泳道视图 · {lanes.length} 位主要人物 · {events.length} 事件
        <span className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z * 0.8))} className="h-6 w-6 grid place-items-center rounded border border-border">−</button>
          <button type="button" onClick={() => setZoom((z) => Math.min(3, z * 1.25))} className="h-6 w-6 grid place-items-center rounded border border-border">＋</button>
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${height}`} className="w-full min-w-[700px] rounded-lg bg-background/60 border border-border">
        {/* 泳道背景 + 人物标签 */}
        {lanes.map((l, i) => {
          const y = yOf(i);
          const active = hoverPerson === l.name;
          return (
            <g key={l.name} onMouseEnter={() => setHoverPerson(l.name)} onMouseLeave={() => setHoverPerson(null)}>
              <rect x={0} y={y - LANE_H / 2} width={W} height={LANE_H} fill={active ? 'rgba(245,166,35,0.06)' : i % 2 ? 'rgba(255,255,255,0.015)' : 'transparent'} />
              <line x1={LABEL_W} y1={y} x2={W} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              <text x={LABEL_W - 10} y={y + 4} textAnchor="end" fontSize="12" fill={active ? '#F5A623' : 'rgba(255,255,255,0.7)'}>
                {l.name.length > 7 ? l.name.slice(0, 6) + '…' : l.name}
              </text>
              <text x={LABEL_W - 10} y={y + 16} textAnchor="end" fontSize="9" fill="rgba(255,255,255,0.3)" className="font-mono-nums">
                {l.count}事件
              </text>
            </g>
          );
        })}

        {/* 章节刻度 */}
        {chapters.filter((c, i) => i % Math.ceil(chapters.length / 10) === 0).map((c) => (
          <g key={c}>
            <line x1={xOf(c)} y1={18} x2={xOf(c)} y2={height - 5} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
            <text x={xOf(c)} y={12} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.4)" className="font-mono-nums">Ch.{c}</text>
          </g>
        ))}

        {/* 交汇线 */}
        {convergences.map((c, i) => (
          <line key={i} x1={c.x} y1={yOf(laneIndex.get(c.persons[0])!)} x2={c.x} y2={yOf(laneIndex.get(c.persons[c.persons.length - 1])!)} stroke="#F5A623" strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
        ))}

        {/* 事件点 */}
        {lanes.map((l) => {
          const evs = personEvents[l.name] || [];
          return evs.map((e, i) => {
            const x = xOf(e.chapter);
            const y = yOf(laneIndex.get(l.name)!);
            const r = importanceRadius(e.importance);
            return (
              <g key={i} onClick={() => navigate(`/documents/${docId}/reading?chapter=${e.chapter}`)} className="cursor-pointer" opacity={hoverPerson && hoverPerson !== l.name ? 0.3 : 1}>
                <circle cx={x} cy={y} r={r + 3} fill={EVENT_COLORS[e.type] || '#6b7280'} opacity="0.15" />
                <circle cx={x} cy={y} r={r} fill={EVENT_COLORS[e.type] || '#6b7280'} />
                <title>{`Ch.${e.chapter} ${e.summary}`}</title>
              </g>
            );
          });
        })}
      </svg>
    </div>
  );
}
