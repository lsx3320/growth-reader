import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { User, MapPin, Sparkles } from 'lucide-react';
import { fetchPersons, fetchPersonProfile } from '@/api/client';
import type { PersonSummary, PersonProfile } from '@/api/types';

export default function PersonsPage() {
  const { id = '', name: personParam } = useParams();
  const navigate = useNavigate();
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [profile, setProfile] = useState<PersonProfile | null>(null);

  useEffect(() => {
    fetchPersons(id).then(setPersons).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!personParam) return setProfile(null);
    fetchPersonProfile(id, personParam).then(setProfile).catch(() => {});
  }, [id, personParam]);

  return (
    <div className="flex gap-5">
      {/* 人物列表 */}
      <div className="w-72 shrink-0 space-y-2">
        <h2 className="text-sm font-medium px-1 mb-3">人物（按重要度）</h2>
        {persons.map((p) => (
          <button
            key={p.name}
            onClick={() => navigate(`/documents/${id}/persons/${encodeURIComponent(p.name)}`)}
            className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
              personParam === p.name ? 'border-primary/60 bg-primary/10' : 'border-border bg-card hover:border-primary/40'
            }`}
          >
            <div className="h-8 w-8 rounded-full bg-primary/15 text-primary grid place-items-center shrink-0">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{p.name}</p>
              <p className="text-xs text-muted-foreground font-mono-nums">
                {p.experience_count} 经历 · {p.highlight_count} 亮点 · 首见 Ch.{p.first_chapter}
              </p>
              {p.growth_summary && (
                <p className="text-[11px] text-muted-foreground/80 mt-1 line-clamp-2 leading-5">{p.growth_summary}</p>
              )}
            </div>
          </button>
        ))}
        {persons.length === 0 && <p className="text-sm text-muted-foreground px-1">暂无人物，请先运行分析</p>}
      </div>

      {/* 档案 */}
      <div className="flex-1 min-w-0">
        {!profile ? (
          <div className="text-center py-20 text-muted-foreground text-sm">选择左侧一个人物查看成长档案</div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-primary/15 text-primary grid place-items-center">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">{profile.name}</h2>
                  {profile.aliases.length > 0 && (
                    <p className="text-xs text-muted-foreground">别名：{profile.aliases.join(' / ')}</p>
                  )}
                </div>
              </div>
              {profile.growth_summary && (
                <p className="text-sm text-muted-foreground leading-6 mt-3">{profile.growth_summary}</p>
              )}
            </div>

            {/* 成长亮点 */}
            {profile.highlights.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="h-4 w-4 text-primary" /> 成长亮点
                </h3>
                {profile.highlights.map((h, i) => (
                  <div key={i} className="flex gap-3 rounded-lg border border-border p-3 bg-muted/20">
                    <div className={`shrink-0 w-1 rounded-full ${h.importance === 'high' ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{h.title}</span>
                        {h.phase && <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/15 text-primary">{h.phase}</span>}
                        <span className="text-[10px] px-2 py-0.5 rounded-full border border-border text-muted-foreground">{h.type}</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">{h.summary}</p>
                      <p className="text-xs text-muted-foreground/70 font-mono-nums mt-1.5">
                        Ch.{h.chapter}{h.location ? ` · ${h.location}` : ''}{h.time !== '不详' ? ` · ${h.time}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 关键经历 */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                <MapPin className="h-4 w-4 text-primary" /> 关键经历（按章序）
              </h3>
              {profile.experiences.map((e, i) => (
                <div key={i} className="flex gap-3 rounded-lg border border-border p-3">
                  <span className="font-mono-nums text-primary text-sm w-14 shrink-0">Ch.{e.chapter}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{e.summary}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      <span className="mr-2">{e.type}</span>
                      {e.location ? `📍 ${e.location}` : ''}
                      {e.time !== '不详' ? ` · ${e.time}` : ''}
                      {e.key_turn && <span className="ml-2 text-amber-400">★ 关键转折</span>}
                    </p>
                    {e.growth_insight && (
                      <p className="text-xs text-muted-foreground/80 mt-1">💡 {e.growth_insight}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
