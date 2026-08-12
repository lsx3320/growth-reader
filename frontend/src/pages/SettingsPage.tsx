import { useEffect, useState } from 'react';
import { KeyRound, Save, Zap } from 'lucide-react';
import { fetchLlmSettings, saveLlmSettings, testLlm } from '@/api/client';

export default function SettingsPage() {
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com/v1');
  const [model, setModel] = useState('deepseek-chat');
  const [maxTokens, setMaxTokens] = useState(8192);
  const [apiKey, setApiKey] = useState('');
  const [configured, setConfigured] = useState(false);
  const [masked, setMasked] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok?: boolean; reply?: string; error?: string } | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetchLlmSettings()
      .then((s) => {
        setBaseUrl(s.base_url);
        setModel(s.model);
        setMaxTokens(s.max_tokens);
        setConfigured(s.configured);
        setMasked(s.api_key_masked);
      })
      .catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg('');
    try {
      const s = await saveLlmSettings({ api_key: apiKey || undefined, base_url: baseUrl, model, max_tokens: maxTokens });
      setConfigured(s.configured);
      setMasked(s.api_key_masked);
      setApiKey('');
      setMsg('已保存');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await testLlm());
    } catch (e) {
      setTestResult({ ok: false, error: e instanceof Error ? e.message : '测试失败' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">设置</h1>
        <p className="text-sm text-muted-foreground mt-1">LLM 连接配置（DeepSeek，OpenAI 兼容）</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm text-muted-foreground">API Key</label>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={masked ? `${masked}（留空保持不变）` : 'sk-…'}
              className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-sm font-mono-nums"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            优先级：此处的 Key → 环境变量 → ~/.claude/settings.json（自动检测）
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm text-muted-foreground">Base URL</label>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm font-mono-nums"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm text-muted-foreground">模型</label>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm font-mono-nums"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-accent disabled:opacity-50">
            <Save className="h-3.5 w-3.5" /> 保存
          </button>
          <button type="button" onClick={test} disabled={testing} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-border text-sm hover:border-primary/40 disabled:opacity-50">
            <Zap className={`h-3.5 w-3.5 ${testing ? 'animate-pulse' : ''}`} /> 连通性测试
          </button>
          {configured && <span className="text-xs text-green-400">已配置</span>}
          {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
        </div>

        {testResult && (
          <div className={`text-sm rounded-lg px-4 py-3 border ${testResult.ok ? 'text-green-400 border-green-500/30 bg-green-500/10' : 'text-destructive border-destructive/30 bg-destructive/10'}`}>
            {testResult.ok ? `连接正常，模型回复：${testResult.reply}` : `连接失败：${testResult.error}`}
          </div>
        )}
      </div>
    </div>
  );
}
