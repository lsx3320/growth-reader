import { NavLink, Outlet } from 'react-router-dom';
import {
  BookOpen,
  Scissors,
  FlaskConical,
  Users,
  Share2,
  Clock3,
  Map as MapIcon,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchHealth } from '@/api/client';

interface NavItem {
  to: string;
  label: string;
  icon: typeof BookOpen;
  end?: boolean;
  needDoc?: boolean;
}

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: '工作区',
    items: [{ to: '/', label: '我的文档', icon: BookOpen, end: true }],
  },
  {
    label: '文档流程',
    items: [
      { to: '/documents/:id/slice', label: '切片调整', icon: Scissors, needDoc: true },
      { to: '/documents/:id/analysis', label: '分析任务', icon: FlaskConical, needDoc: true },
    ],
  },
  {
    label: '分析视图',
    items: [
      { to: '/documents/:id/reading', label: '阅读', icon: BookOpen, needDoc: true },
      { to: '/documents/:id/persons', label: '人物成长', icon: Users, needDoc: true },
      { to: '/documents/:id/relations', label: '人物关系', icon: Share2, needDoc: true },
      { to: '/documents/:id/timeline', label: '成长时间线', icon: Clock3, needDoc: true },
      { to: '/documents/:id/journey', label: '旅程地图', icon: MapIcon, needDoc: true },
    ],
  },
  {
    label: '系统',
    items: [{ to: '/settings', label: '设置', icon: Settings }],
  },
];

export default function AppLayout() {
  const [llmOk, setLlmOk] = useState(false);
  const [model, setModel] = useState('');
  const [firstDocId, setFirstDocId] = useState<string>('');

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setLlmOk(!!h.llm_configured);
        setModel(h.model || '');
      })
      .catch(() => {});
    // 首页无文档 ID 时，用第一个文档作为默认分析对象
    fetch('/api/documents')
      .then((r) => r.json())
      .then((docs: { id: string }[]) => {
        if (docs.length) setFirstDocId(docs[0].id);
      })
      .catch(() => {});
  }, []);

  // 当前文档 id：优先 URL 里的，否则用第一个文档
  const pathDoc = window.location.pathname.match(/\/documents\/([^/]+)/)?.[1] || firstDocId;
  const currentDoc = pathDoc || '';

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="w-60 shrink-0 border-r border-border bg-card/60 flex flex-col">
        <div className="flex items-center gap-2 px-5 h-14 border-b border-border">
          <Sparkles className="h-5 w-5 text-primary" />
          <span className="font-semibold text-base tracking-wide">成长志</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1 text-[11px] font-medium tracking-widest text-muted-foreground uppercase">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  // 文档相关导航：用当前文档替换 :id；无文档时禁用
                  const to = item.needDoc ? (currentDoc ? item.to.replace(':id', currentDoc) : '#') : item.to;
                  const disabled = item.needDoc && !currentDoc;
                  return (
                    <NavLink
                      key={item.to}
                      to={to}
                      end={item.end}
                      aria-disabled={disabled || undefined}
                      onClick={(e) => disabled && e.preventDefault()}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] transition-colors ${
                          disabled
                            ? 'text-muted-foreground/40 cursor-not-allowed'
                            : isActive
                              ? 'bg-accent/15 text-primary border-l-2 border-primary'
                              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground border-l-2 border-transparent'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 shrink-0 border-b border-border bg-card/40 flex items-center justify-between px-6">
          <span className="text-sm text-muted-foreground">人物成长分析工作台</span>
          <span
            className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border ${
              llmOk
                ? 'text-green-400 border-green-500/30 bg-green-500/10'
                : 'text-amber-400 border-amber-500/30 bg-amber-500/10'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${llmOk ? 'bg-green-400' : 'bg-amber-400'}`} />
            {llmOk ? `已配置 · ${model}` : '未配置 LLM · 去设置'}
          </span>
        </header>
        <main className="flex-1 overflow-y-auto grid-bg">
          <div className="max-w-[1400px] mx-auto p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
