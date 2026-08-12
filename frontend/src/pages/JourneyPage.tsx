import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Play, Pause, MapPin } from 'lucide-react';
import { fetchJourney, fetchPersons } from '@/api/client';
import type { JourneyData } from '@/api/types';

const W = 900;
const H = 560;
const CX = W / 2;
const CY = H / 2;

// 简单螺旋布局：按停留章数权重把地点摆开
function spiralLayout(points: JourneyData['points']) {
  const unique: { location: string; stay: number; firstChapter: number; experience?: string | null; time: string }[] = [];
  const seen = new Map<string, number>();
  for (const p of points) {
    if (!seen.has(p.location)) {
      seen.set(p.location, unique.length);
      unique.push({ location: p.location, stay: p.stay_chapters, firstChapter: p.chapter, experience: p.experience, time: p.time });
    } else {
      unique[seen.get(p.location)!].stay += p.stay_chapters;
    }
  }
  // 按停留章数降序排列（重要地点靠内）
  unique.sort((a, b) => b.stay - a.stay);
  const positions: Record<string, { x: number; y: number }> = {};
  unique.forEach((u, i) => {
    const angle = (i / Math.max(unique.length, 1)) * Math.PI * 2;
    const radius = Math.min(150 + (unique.length - 1 - i) * 42, 320);
    positions[u.location] = {
      x: CX + radius * Math.cos(angle),
      y: CY + radius * Math.sin(angle) * 0.6,
    };
  });
  return { unique, positions };
}

export default function JourneyPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<JourneyData | null>(null);
  const [person, setPerson] = useState('');
  const [persons, setPersons] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [idx, setIdx] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [selectedLoc, setSelectedLoc] = useState<string | null>(null);

  useEffect(() => {
    fetchJourney(id, person || undefined).then(setData).catch(() => {});
  }, [id, person]);

  useEffect(() => {
    if (data?.persons) setPersons(data.persons);
    else fetchPersons(id).then((ps) => setPersons(ps.map((p) => p.name))).catch(() => {});
  }, [data, id]);

  const { unique, positions } = useMemo(
    () => (data ? spiralLayout(data.points) : { unique: [], positions: {} }),
    [data]
  );

  const visited = unique.slice(0, Math.min(idx + 1, unique.length));
  const path = visited.map((u) => positions[u.location]).filter(Boolean);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setIdx((i) => {
        if (i >= unique.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 900 / speed);
    return () => clearInterval(timer);
  }, [playing, speed, unique.length]);

  const polyline = path.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">旅程路线图</h1>
          <p className="text-sm text-muted-foreground mt-1">人物走过的地点轨迹，节点大小 = 停留章数</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={person} onChange={(e) => { setPerson(e.target.value); setIdx(0); }} aria-label="选择人物" className="h-9 rounded-lg border border-input bg-card px-3 text-sm">
            <option value="">全部</option>
            {persons.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="播放速度" className="h-9 rounded-lg border border-input bg-card px-3 text-sm">
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
          </select>
          <button
            type="button"
            onClick={() => { setPlaying((v) => !v); }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-accent"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {playing ? '暂停' : '播放'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-background/60">
          {/* 网格 + 箭头 */}
          <defs>
            <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M32 0H0V32" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
            </pattern>
            <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill="rgba(245,166,35,0.7)" />
            </marker>
          </defs>
          <rect width={W} height={H} fill="url(#grid)" />

          {/* 轨迹线：全量虚线 + 已走实线（带箭头） */}
          {unique.length > 1 && (
            <>
              <path
                d={unique.map((u, i) => `${i === 0 ? 'M' : 'L'}${positions[u.location].x},${positions[u.location].y}`).join(' ')}
                fill="none"
                stroke="rgba(245,166,35,0.2)"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              {polyline && (
                <path
                  d={polyline}
                  fill="none"
                  stroke="#F5A623"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  markerEnd={path.length > 1 ? 'url(#arrowhead)' : undefined}
                />
              )}
            </>
          )}

          {/* 节点（全部渲染；未到达的暗色） */}
          {unique.map((u, i) => {
            const p = positions[u.location];
            const r = Math.min(6 + u.stay * 1.8, 22);
            const reached = i <= idx;
            const isCurrent = i === idx && playing;
            const isStart = i === 0;
            const isEnd = i === unique.length - 1 && i > 0;
            const isSelected = selectedLoc === u.location;
            return (
              <g
                key={u.location}
                onClick={() => setSelectedLoc(u.location)}
                onDoubleClick={() => navigate(`/documents/${id}/reading?chapter=${u.firstChapter}`)}
                className="cursor-pointer"
                opacity={reached ? 1 : 0.35}
              >
                <circle
                  cx={p.x} cy={p.y} r={r}
                  fill={isSelected ? 'rgba(245,166,35,0.35)' : isStart ? 'rgba(52,211,153,0.25)' : isEnd ? 'rgba(96,165,250,0.25)' : 'rgba(245,166,35,0.18)'}
                  stroke={isStart ? '#34D399' : isEnd ? '#60A5FA' : reached ? '#F5A623' : 'rgba(255,255,255,0.3)'}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                {isCurrent && <circle cx={p.x} cy={p.y} r={r} fill="none" stroke="#F5A623" strokeWidth="2"><animate attributeName="r" values={`${r};${r + 12}`} dur="1.2s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.8;0.1" dur="1.2s" repeatCount="indefinite" /></circle>}
                <circle cx={p.x} cy={p.y} r="3" fill={isStart ? '#34D399' : isEnd ? '#60A5FA' : '#F5A623'} />
                {/* 起终点标记 */}
                {isStart && <text x={p.x} y={p.y - r - 24} textAnchor="middle" fontSize="10" fill="#34D399" fontWeight="600">起点</text>}
                {isEnd && <text x={p.x} y={p.y - r - 24} textAnchor="middle" fontSize="10" fill="#60A5FA" fontWeight="600">终点</text>}
                <text x={p.x} y={p.y - r - 8} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.75)">
                  {u.location}
                </text>
                <text x={p.x} y={p.y + r + 12} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.4)" className="font-mono-nums">
                  Ch.{u.firstChapter}
                </text>
              </g>
            );
          })}
        </svg>

        {/* 地点列表 */}
        <div className="mt-3 flex flex-wrap gap-2">
          {unique.map((u, i) => (
            <button
              key={u.location}
              type="button"
              onClick={() => setSelectedLoc(u.location)}
              className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                selectedLoc === u.location
                  ? 'border-primary text-primary bg-primary/10'
                  : i <= idx
                    ? 'border-primary/40 text-foreground'
                    : 'border-border text-muted-foreground'
              }`}
            >
              {i === 0 ? '🟢' : i === unique.length - 1 ? '🔵' : ''} <MapPin className="h-3 w-3" /> {u.location}
              <span className="font-mono-nums text-muted-foreground">×{u.stay}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 选中地点的经历明细 */}
      {selectedLoc && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h3 className="text-sm font-medium flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" /> {selectedLoc} 的经历
            <span className="ml-auto">
              <button type="button" onClick={() => navigate(`/documents/${id}/reading?chapter=${unique.find((u) => u.location === selectedLoc)?.firstChapter}`)} className="text-xs text-primary hover:underline">去原文 →</button>
            </span>
          </h3>
          <div className="space-y-1.5">
            {(data?.points || [])
              .filter((p) => p.location === selectedLoc)
              .map((p, i) => (
                <div key={i} className="flex gap-3 rounded-lg border border-border p-2 text-sm">
                  <span className="font-mono-nums text-primary shrink-0">Ch.{p.chapter}</span>
                  <span className="text-muted-foreground flex-1">{p.experience || '（在该地停留）'}</span>
                  {p.time !== '不详' && <span className="text-xs text-muted-foreground/60 shrink-0">{p.time}</span>}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
