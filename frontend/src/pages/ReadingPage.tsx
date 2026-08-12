// 电子书质感阅读器：纸白/护眼/夜间主题、沉浸模式、字号行距字体调节、滚动进度
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, List, Users, Settings2, Maximize, Minimize } from 'lucide-react';
import { fetchChapters, fetchChapter } from '@/api/client';
import type { ChapterInfo } from '@/api/types';
import { highlightText, type HighlightEntity } from '@/lib/entityHighlight';
import { useReadingSettings } from '@/stores/readingSettingsStore';
import ReadingSettingsPanel from '@/components/reading/ReadingSettingsPanel';

export default function ReadingPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { theme, fontSize, lineHeight, font, immersive, setImmersive } = useReadingSettings();

  const [chapters, setChapters] = useState<ChapterInfo[]>([]);
  const [current, setCurrent] = useState(1);
  const [content, setContent] = useState('');
  const [entities, setEntities] = useState<HighlightEntity[]>([]);
  const [showToc, setShowToc] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [person, setPerson] = useState<{ name: string; type: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const targetChapter = Number(searchParams.get('chapter')) || 0;
  const immersiveFromUrl = searchParams.get('immersive') === '1';
  const currentTitle = chapters.find((c) => c.chapter_num === current)?.title || '';

  // 支持 ?immersive=1 直达沉浸模式
  useEffect(() => {
    if (immersiveFromUrl) setImmersive(true);
  }, [immersiveFromUrl, setImmersive]);

  // 加载章节
  useEffect(() => {
    fetchChapters(id)
      .then((chs) => {
        setChapters(chs);
        if (chs.length) {
          const target = targetChapter && chs.find((c) => c.chapter_num === targetChapter) ? targetChapter : chs[0].chapter_num;
          load(target);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, targetChapter]);

  const load = async (n: number) => {
    setCurrent(n);
    try {
      const data = await fetchChapter(id, n);
      setContent(data.chapter.content);
      setEntities(data.entities.map((e) => ({ name: e.name, type: e.type })));
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      setProgress(0);
    } catch {
      setContent('（章节加载失败）');
    }
  };

  // 滚动进度
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [content]);

  // Esc 退出沉浸
  useEffect(() => {
    if (!immersive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImmersive(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [immersive, setImmersive]);

  const prev = () => {
    const i = chapters.findIndex((c) => c.chapter_num === current);
    if (i > 0) load(chapters[i - 1].chapter_num);
  };
  const next = () => {
    const i = chapters.findIndex((c) => c.chapter_num === current);
    if (i >= 0 && i < chapters.length - 1) load(chapters[i + 1].chapter_num);
  };

  const paragraphs = useMemo(() => content.split(/\n{2,}/), [content]);
  const openPerson = (name: string, type: string) => {
    if (type !== 'person') return;
    setPerson({ name, type });
  };

  const readerClass = `reader ${theme === 'night' ? 'reader-night' : theme === 'sepia' ? 'reader-sepia' : ''} ${
    font === 'kai' ? 'reader-font-kai' : font === 'sans' ? 'reader-font-sans' : ''
  }`;

  // ===== 沉浸模式：全屏阅读 =====
  if (immersive) {
    return (
      <div className={`reader-immersive ${readerClass}`}>
        <div className="reader-progress-bar" style={{ width: `${progress * 100}%` }} />
        <div ref={scrollRef} className="h-full overflow-y-auto reader-surface">
          {/* 顶部：书名 · 章节 · 进度 */}
          <div className="sticky top-0 z-10 flex items-center justify-between px-8 py-3 backdrop-blur-sm bg-[var(--reader-bg)]/85 border-b border-[var(--reader-border)]">
            <button type="button" onClick={() => setImmersive(false)} className="text-sm text-[var(--reader-muted)] hover:text-[var(--reader-accent)] transition-colors">
              ← 退出沉浸
            </button>
            <span className="text-sm text-[var(--reader-muted)] truncate px-4">
              {currentTitle}
            </span>
            <span className="font-mono-nums text-sm text-[var(--reader-muted)]">
              {Math.round(progress * 100)}%
            </span>
          </div>

          {/* 正文 */}
          <div className="max-w-[680px] mx-auto px-8 py-10">
            <h2 className="reader-chapter-title">{currentTitle.replace(/^##\s*/, '')}</h2>
            <article className="reader-body">
              {paragraphs.map((p, i) => (
                <p key={i}>{highlightText(p, entities, openPerson, true)}</p>
              ))}
            </article>

            {/* 章节结束 */}
            <div className="text-center mt-12 space-y-3">
              <p className="text-sm text-[var(--reader-muted)]">— 本章完 —</p>
              <div className="flex justify-center gap-3">
                <button type="button" onClick={prev} disabled={current === chapters[0]?.chapter_num} className="px-5 py-2 rounded-full border border-[var(--reader-border)] text-sm text-[var(--reader-fg)] hover:border-[var(--reader-accent)] disabled:opacity-40">
                  上一章
                </button>
                <button type="button" onClick={next} disabled={current === chapters[chapters.length - 1]?.chapter_num} className="px-5 py-2 rounded-full border border-[var(--reader-border)] text-sm text-[var(--reader-fg)] hover:border-[var(--reader-accent)] disabled:opacity-40">
                  下一章
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===== 普通阅读模式 =====
  return (
    <div className="flex gap-5 h-full">
      {/* 章节目录 */}
      {showToc && (
        <aside className="w-60 shrink-0 space-y-1 overflow-y-auto pr-2">
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="text-xs text-muted-foreground font-medium">章节目录</span>
            <button type="button" onClick={() => setShowToc(false)} className="text-xs text-muted-foreground hover:text-foreground">收起</button>
          </div>
          {chapters.map((ch) => (
            <button
              key={ch.chapter_num}
              onClick={() => load(ch.chapter_num)}
              className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] transition-colors ${
                ch.chapter_num === current ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
              }`}
            >
              <span className="font-mono-nums mr-1.5">Ch.{ch.chapter_num}</span>
              <span className="truncate">{ch.title.replace(/^##\s*/, '')}</span>
            </button>
          ))}
        </aside>
      )}

      {/* 阅读区 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* 工具栏 */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setShowToc((v) => !v)} className="h-8 w-8 grid place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground" aria-label="章节目录">
              <List className="h-4 w-4" />
            </button>
            <button type="button" onClick={prev} disabled={current === chapters[0]?.chapter_num} className="h-8 w-8 grid place-items-center rounded-lg border border-border text-muted-foreground disabled:opacity-40" aria-label="上一章">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={next} disabled={current === chapters[chapters.length - 1]?.chapter_num} className="h-8 w-8 grid place-items-center rounded-lg border border-border text-muted-foreground disabled:opacity-40" aria-label="下一章">
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="text-sm text-muted-foreground font-mono-nums">Ch.{current}</span>
            <span className="text-sm truncate max-w-56">{currentTitle.replace(/^##\s*/, '')}</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setShowSettings((v) => !v)} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary/40">
              <Settings2 className="h-3.5 w-3.5" /> 阅读设置
            </button>
            <button type="button" onClick={() => setImmersive(true)} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full bg-primary/15 text-primary hover:bg-primary/25">
              <Maximize className="h-3.5 w-3.5" /> 沉浸阅读
            </button>
            <button type="button" onClick={() => navigate(`/documents/${id}/persons`)} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary/40">
              <Users className="h-3.5 w-3.5" /> 人物成长
            </button>
          </div>
        </div>

        {/* 阅读设置浮条 */}
        {showSettings && (
          <div className="mb-3 flex justify-center">
            <ReadingSettingsPanel />
          </div>
        )}

        {/* 阅读器正文 */}
        <div ref={scrollRef} className={`flex-1 overflow-y-auto rounded-xl border border-[var(--reader-border)] ${readerClass} reader-surface relative`}>
          <div className="reader-progress-bar" style={{ width: `${progress * 100}%` }} />
          <div className="max-w-[680px] mx-auto px-10 py-10">
            <h2 className="reader-chapter-title">{currentTitle.replace(/^##\s*/, '')}</h2>
            <article className="reader-body">
              {paragraphs.map((p, i) => (
                <p key={i}>{highlightText(p, entities, openPerson, true)}</p>
              ))}
            </article>
            <div className="text-center mt-10 text-sm text-[var(--reader-muted)]">— 本章完 · {Math.round(progress * 100)}% —</div>
          </div>
        </div>
      </div>

      {/* 人物快捷面板 */}
      {person && (
        <aside className="w-72 shrink-0 rounded-xl border border-border bg-card p-4 space-y-3 h-fit sticky top-0">
          <div className="flex items-center justify-between">
            <span className="font-medium">{person.name}</span>
            <button type="button" onClick={() => setPerson(null)} className="text-xs text-muted-foreground hover:text-foreground">关闭</button>
          </div>
          <p className="text-xs text-muted-foreground">点击文中人物高亮，查看其成长档案</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => navigate(`/documents/${id}/persons/${encodeURIComponent(person.name)}`)} className="flex-1 text-xs px-3 py-2 rounded-lg bg-primary/15 text-primary hover:bg-primary/25">
              查看成长档案
            </button>
            <button type="button" onClick={() => navigate(`/documents/${id}/timeline`)} className="flex-1 text-xs px-3 py-2 rounded-lg border border-border text-muted-foreground hover:border-primary/40">
              时间线
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
