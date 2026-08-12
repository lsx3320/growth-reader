// 人物关系图：主角居中，其他人按重要度辐射分布；可拖拽、悬停高亮关系、点击看档案
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RelationGraph, RelationNode } from '@/api/types';

const W = 1000;
const H = 640;
const CX = W / 2;
const CY = H / 2;

interface LayoutNode extends RelationNode {
  x: number;
  y: number;
  r: number;
}

function radialLayout(graph: RelationGraph): LayoutNode[] {
  const main = graph.nodes.find((n) => n.is_main);
  const others = graph.nodes.filter((n) => !n.is_main).sort((a, b) => b.experience_count - a.experience_count);
  const baseRadius = 210;
  const nodes: LayoutNode[] = [];
  if (main) {
    nodes.push({ ...main, x: CX, y: CY, r: Math.min(46, 22 + main.experience_count * 0.12) });
  }
  others.forEach((n, i) => {
    const angle = (i / Math.max(others.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const radius = baseRadius + (i % 3) * 40;
    nodes.push({
      ...n,
      x: CX + radius * Math.cos(angle),
      y: CY + radius * Math.sin(angle) * 0.72,
      r: Math.min(30, 10 + n.experience_count * 0.05),
    });
  });

  // 简单斥力迭代：避免节点重叠
  for (let iter = 0; iter < 60; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(Math.hypot(dx, dy), 1);
        const minDist = a.r + b.r + 18;
        if (dist < minDist) {
          const push = ((minDist - dist) / dist) * 0.4;
          if (!a.is_main) a.x -= dx * push;
          if (!b.is_main) b.x += dx * push;
          if (!a.is_main) a.y -= dy * push;
          if (!b.is_main) b.y += dy * push;
        }
      }
    }
  }
  // 主角永远居中
  const mainNode = nodes.find((n) => n.is_main);
  if (mainNode) {
    mainNode.x = CX;
    mainNode.y = CY;
  }
  return nodes;
}

export default function RelationGraphView({ graph, docId }: { graph: RelationGraph; docId: string }) {
  const navigate = useNavigate();
  const [hover, setHover] = useState<string | null>(null);
  const [nodes, setNodes] = useState<LayoutNode[]>([]);
  const [, setDragTick] = useState(0);

  useEffect(() => {
    setNodes(radialLayout(graph));
  }, [graph]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const connected = useMemo(() => {
    if (!hover) return new Set<string>();
    const set = new Set<string>([hover]);
    graph.edges.forEach((e) => {
      if (e.source === hover) set.add(e.target);
      if (e.target === hover) set.add(e.source);
    });
    return set;
  }, [hover, graph.edges]);

  const onDrag = (id: string, e: React.PointerEvent<SVGGElement>) => {
    const el = e.currentTarget;
    const move = (ev: PointerEvent) => {
      const svg = el.ownerSVGElement?.getBoundingClientRect();
      if (!svg) return;
      const x = ((ev.clientX - svg.left) / svg.width) * W;
      const y = ((ev.clientY - svg.top) / svg.height) * H;
      setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, x, y } : n)));
      setDragTick((t) => t + 1);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl bg-background/60 select-none">
      <defs>
        <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" />

      {/* 边 */}
      {graph.edges.map((e, i) => {
        const a = nodeById.get(e.source);
        const b = nodeById.get(e.target);
        if (!a || !b) return null;
        const active = hover && (e.source === hover || e.target === hover);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        return (
          <g key={i}>
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={active ? '#F5A623' : e.is_main_link ? 'rgba(245,166,35,0.4)' : 'rgba(255,255,255,0.14)'}
              strokeWidth={active ? 2.5 : 1.5}
              strokeDasharray={e.is_main_link ? 'none' : '4 4'}
            />
            {hover && active && (
              <g>
                <rect x={midX - 38} y={midY - 12} width={76} height={22} rx={11} fill="rgba(18,18,20,0.9)" stroke="#F5A623" strokeWidth="1" />
                <text x={midX} y={midY + 4} textAnchor="middle" fontSize="10" fill="#F5A623">{e.type}</text>
              </g>
            )}
          </g>
        );
      })}

      {/* 节点 */}
      {nodes.map((n) => {
        const active = hover === n.id || connected.has(n.id);
        const dimmed = hover && !connected.has(n.id);
        const isMain = n.is_main;
        return (
          <g
            key={n.id}
            onPointerDown={(e) => onDrag(n.id, e)}
            onPointerEnter={() => setHover(n.id)}
            onPointerLeave={() => setHover(null)}
            onClick={() => navigate(`/documents/${docId}/persons/${encodeURIComponent(n.name)}`)}
            style={{ cursor: 'grab', opacity: dimmed ? 0.35 : 1 }}
          >
            {isMain && <circle cx={n.x} cy={n.y} r={n.r + 14} fill="none" stroke="rgba(245,166,35,0.5)" strokeWidth="1.5" strokeDasharray="4 4" />}
            <circle cx={n.x} cy={n.y} r={n.r} fill={isMain ? 'rgba(245,166,35,0.25)' : active ? 'rgba(245,166,35,0.2)' : 'rgba(255,255,255,0.06)'} stroke={isMain ? '#F5A623' : active ? '#F5A623' : 'rgba(255,255,255,0.3)'} strokeWidth={isMain ? 2 : 1.2} />
            <circle cx={n.x} cy={n.y} r="2.5" fill={isMain ? '#F5A623' : 'rgba(255,255,255,0.6)'} />
            <text x={n.x} y={n.y + n.r + 14} textAnchor="middle" fontSize="12" fill={isMain ? '#F5A623' : 'rgba(255,255,255,0.8)'} fontWeight={isMain ? 600 : 400}>
              {n.name.length > 8 ? n.name.slice(0, 7) + '…' : n.name}
            </text>
            <text x={n.x} y={n.y + n.r + 28} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.35)" className="font-mono-nums">
              {n.experience_count}经历
            </text>
          </g>
        );
      })}
    </svg>
  );
}
