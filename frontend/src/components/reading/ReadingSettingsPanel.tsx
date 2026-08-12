// 阅读设置浮条：主题 / 字号 / 行距 / 字体
import { useReadingSettings, type ReaderTheme, type ReaderFont } from '@/stores/readingSettingsStore';

const THEMES: { id: ReaderTheme; label: string; swatch: string }[] = [
  { id: 'paper', label: '纸白', swatch: '#f6f1e7' },
  { id: 'sepia', label: '护眼', swatch: '#eae0cd' },
  { id: 'night', label: '夜间', swatch: '#151a17' },
];

const FONTS: { id: ReaderFont; label: string }[] = [
  { id: 'serif', label: '宋体' },
  { id: 'kai', label: '楷体' },
  { id: 'sans', label: '黑体' },
];

export default function ReadingSettingsPanel() {
  const { theme, fontSize, lineHeight, font, setTheme, setFontSize, setLineHeight, setFont } = useReadingSettings();

  return (
    <div className="flex items-center gap-5 rounded-full border border-border bg-card/95 backdrop-blur px-5 py-2.5 shadow-lg">
      {/* 主题 */}
      <div className="flex items-center gap-1.5">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.label}
            onClick={() => setTheme(t.id)}
            className={`h-6 w-6 rounded-full border transition-transform ${theme === t.id ? 'scale-110 ring-2 ring-primary' : 'opacity-70 hover:opacity-100'}`}
            style={{ backgroundColor: t.swatch, borderColor: theme === t.id ? 'var(--primary)' : 'var(--border)' }}
            aria-label={`主题：${t.label}`}
          />
        ))}
      </div>

      <div className="w-px h-5 bg-border" />

      {/* 字号 */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">字号</span>
        <button type="button" onClick={() => setFontSize(Math.max(15, fontSize - 1))} className="h-7 w-7 grid place-items-center rounded-md border border-border text-sm hover:border-primary/50" aria-label="减小字号">−</button>
        <span className="font-mono-nums text-sm w-7 text-center">{fontSize}</span>
        <button type="button" onClick={() => setFontSize(Math.min(22, fontSize + 1))} className="h-7 w-7 grid place-items-center rounded-md border border-border text-sm hover:border-primary/50" aria-label="增大字号">＋</button>
      </div>

      {/* 行距 */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">行距</span>
        <button type="button" onClick={() => setLineHeight(Math.max(1.5, +(lineHeight - 0.15).toFixed(2)))} className="h-7 w-7 grid place-items-center rounded-md border border-border text-sm hover:border-primary/50" aria-label="减小行距">−</button>
        <span className="font-mono-nums text-sm w-7 text-center">{lineHeight.toFixed(2)}</span>
        <button type="button" onClick={() => setLineHeight(Math.min(2.4, +(lineHeight + 0.15).toFixed(2)))} className="h-7 w-7 grid place-items-center rounded-md border border-border text-sm hover:border-primary/50" aria-label="增大行距">＋</button>
      </div>

      <div className="w-px h-5 bg-border" />

      {/* 字体 */}
      <div className="flex items-center gap-1.5">
        {FONTS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFont(f.id)}
            className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${font === f.id ? 'border-primary text-primary bg-primary/10' : 'border-border text-muted-foreground hover:border-primary/40'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}
