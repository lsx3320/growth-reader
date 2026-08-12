import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Upload, FileText, Scissors, Trash2, Clock3 } from 'lucide-react';
import { uploadDocument, fetchDocuments, deleteDocument } from '@/api/client';
import type { DocumentInfo } from '@/api/types';

export default function DashboardPage() {
  const [docs, setDocs] = useState<DocumentInfo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const load = () => fetchDocuments().then(setDocs).catch(() => setDocs([]));
  useEffect(() => {
    load();
  }, []);

  const handleFile = async (file: File) => {
    setError('');
    setUploading(true);
    setProgress(0);
    try {
      const { document: doc, split } = await uploadDocument(file, setProgress);
      await load();
      if (split.is_fallback) {
        navigate(`/documents/${doc.id}/slice`);
      } else {
        // 自动确认切片后进入分析
        await fetch(`/api/documents/${doc.id}/confirm`, { method: 'POST' });
        navigate(`/documents/${doc.id}/analysis`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const remove = async (id: string) => {
    await deleteDocument(id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-wide">我的文档</h1>
          <p className="text-sm text-muted-foreground mt-1">上传人物传记 / 章节化资料，AI 提炼成长历程</p>
        </div>
      </div>

      {/* 上传区 */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="w-full rounded-xl border-2 border-dashed border-border bg-card/40 hover:border-primary/50 transition-colors py-14 flex flex-col items-center gap-3 cursor-pointer disabled:opacity-50"
      >
        {uploading ? (
          <>
            <Upload className="h-8 w-8 text-primary animate-pulse" />
            <span className="text-sm text-muted-foreground">上传中 {progress}%</span>
          </>
        ) : (
          <>
            <Upload className="h-8 w-8 text-primary" />
            <span className="text-sm font-medium">点击上传电子档</span>
            <span className="text-xs text-muted-foreground">支持 TXT / Markdown / PDF（自动转换，扫描件需 MinerU）</span>
          </>
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        accept=".txt,.md,.markdown,.pdf"
        aria-label="上传电子档"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
      />
      {error && <p className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-4 py-3">{error}</p>}

      {/* 文档列表 */}
      {docs.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">
          还没有文档，上传一份开始分析吧
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {docs.map((doc) => (
            <div key={doc.id} className="rounded-xl border border-border bg-card p-4 space-y-3 hover:border-primary/40 transition-colors">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-primary/15 text-primary grid place-items-center shrink-0">
                    <FileText className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium truncate">{doc.title}</p>
                    <p className="text-xs text-muted-foreground font-mono-nums">{doc.total_chapters} 章 · {doc.total_words} 字</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => remove(doc.id)}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                  aria-label="删除"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link to={`/documents/${doc.id}/analysis`} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-primary/15 text-primary hover:bg-primary/25 transition-colors">
                  <Clock3 className="h-3 w-3" /> 开始分析
                </Link>
                <Link to={`/documents/${doc.id}/slice`} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors">
                  <Scissors className="h-3 w-3" /> 切片
                </Link>
                <Link to={`/documents/${doc.id}/reading`} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors">
                  <FileText className="h-3 w-3" /> 阅读
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
