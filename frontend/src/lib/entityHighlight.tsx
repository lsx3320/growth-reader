// 实体高亮：移植自 AI-Reader-V2 的 highlightText 机制
// 按名字长度降序 → 正则转义 → text.split → 同名按类型优先级消歧 → canonical 解析
import React from 'react';

export interface HighlightEntity {
  name: string;
  type: string; // person / location / org
  canonical?: string;
}

// 实体类型 → 颜色（深色版）
export const ENTITY_COLORS: Record<string, string> = {
  person: 'text-blue-400 bg-blue-500/15 border-blue-500/30',
  location: 'text-green-400 bg-green-500/15 border-green-500/30',
  org: 'text-purple-400 bg-purple-500/15 border-purple-500/30',
  // 时间词（成长时间线锚点）
  time: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
};

// 阅读器（纸白背景）配色
const READER_COLORS: Record<string, string> = {
  person: 'hl-person',
  location: 'hl-location',
  org: 'hl-org',
  time: 'hl-time',
};

const TYPE_PRIORITY: Record<string, number> = { person: 5, org: 4, location: 3 };

export function highlightText(
  text: string,
  entities: HighlightEntity[],
  onEntityClick?: (name: string, type: string) => void,
  reader?: boolean
): React.ReactNode {
  const filtered = entities
    .filter((e) => e.name && e.name.length >= 2)
    .sort((a, b) => b.name.length - a.name.length);

  if (filtered.length === 0) return text;

  // 去重 + 消歧：同名保留类型优先级高的
  const nameToType = new Map<string, string>();
  const nameToCanonical = new Map<string, string>();
  const seen = new Set<string>();
  for (const e of filtered) {
    if (seen.has(e.name)) continue;
    seen.add(e.name);
    const prev = nameToType.get(e.name);
    if (!prev || (TYPE_PRIORITY[e.type] ?? 0) > (TYPE_PRIORITY[prev] ?? 0)) {
      nameToType.set(e.name, e.type);
    }
    if (e.canonical) nameToCanonical.set(e.name, e.canonical);
  }

  const pattern = new RegExp(
    `(${[...nameToType.keys()].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g'
  );

  const parts = text.split(pattern);
  return parts.map((part, i) => {
    const type = nameToType.get(part);
    if (!type) return part;
    const canonical = nameToCanonical.get(part) ?? part;
    const colorClass = reader ? READER_COLORS[type] || '' : ENTITY_COLORS[type] || '';
    return (
      <span
        key={i}
        onClick={() => onEntityClick?.(canonical, type)}
        className={`cursor-pointer rounded-sm px-0.5 hover:opacity-80 ${colorClass}`}
        title={`${canonical} (${type})`}
      >
        {part}
      </span>
    );
  });
}
