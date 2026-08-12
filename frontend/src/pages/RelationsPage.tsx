import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Network } from 'lucide-react';
import { fetchRelations, fetchPersons } from '@/api/client';
import type { RelationGraph } from '@/api/types';
import RelationGraphView from '@/components/relations/RelationGraph';

export default function RelationsPage() {
  const { id = '' } = useParams();
  const [graph, setGraph] = useState<RelationGraph | null>(null);
  const [focus, setFocus] = useState('');
  const [persons, setPersons] = useState<string[]>([]);

  useEffect(() => {
    fetchRelations(id, focus || undefined).then(setGraph).catch(() => setGraph(null));
  }, [id, focus]);

  useEffect(() => {
    fetchPersons(id).then((ps) => setPersons(ps.map((p) => p.name))).catch(() => {});
  }, [id]);

  // 关系类型图例
  const relationTypes = graph
    ? Array.from(new Set(graph.edges.map((e) => e.type))).sort()
    : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">人物关系</h1>
          <p className="text-sm text-muted-foreground mt-1">主角与其他人物的关系网络 · 拖动节点 · 悬停看关系 · 点击看档案</p>
        </div>
        <select
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          aria-label="选择主角"
          className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
        >
          <option value="">主角（经历最多）</option>
          {persons.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {graph ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 mb-3 text-sm text-muted-foreground">
            <Network className="h-4 w-4 text-primary" />
            主角 <span className="text-primary font-medium">{graph.main}</span> · {graph.nodes.length} 个相关人物 · {graph.edges.length} 条关系
            <span className="ml-auto text-xs">实线=直接关系 · 虚线=次要关系 · 悬停边看类型</span>
          </div>
          <RelationGraphView graph={graph} docId={id} />

          {/* 关系类型图例 */}
          {relationTypes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
              {relationTypes.map((t) => (
                <span key={t} className="text-xs px-2.5 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary/90">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-20 text-muted-foreground text-sm">暂无关系数据，请先运行分析</div>
      )}
    </div>
  );
}
