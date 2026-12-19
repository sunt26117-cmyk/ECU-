import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Eye, FileText, Search, X } from 'lucide-react';
import { getFileRecord } from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta } from '../../types/schema';
import { OfflineFilePreviewPane } from '../common/OfflineFilePreviewPane';

export function QuickGuideDrawer() {
  const {
    data,
    guideQuickDrawerOpen,
    setGuideQuickDrawerOpen,
    setPreviewAttachment,
    showNotice,
  } = useWorkspace();

  const [mode, setMode] = useState<'guides' | 'docs'>('guides');
  const [query, setQuery] = useState('');
  const [selectedGuideId, setSelectedGuideId] = useState<string>(
    data.sceneGuides[0]?.id ?? ''
  );
  const [inlineDoc, setInlineDoc] = useState<AttachmentMeta | null>(null);

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.sceneGuides;
    return data.sceneGuides.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.keywords.some((k) => k.toLowerCase().includes(q)) ||
        g.purpose.toLowerCase().includes(q)
    );
  }, [data.sceneGuides, query]);

  const allOfflineDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Array<{ doc: AttachmentMeta; sourceLabel: string }> = [];
    for (const g of data.sceneGuides) {
      for (const d of g.docs) {
        if (
          !q ||
          d.name.toLowerCase().includes(q) ||
          g.title.toLowerCase().includes(q)
        ) {
          list.push({ doc: d, sourceLabel: `流程 · ${g.title}` });
        }
      }
    }
    return list;
  }, [data.sceneGuides, query]);

  if (!guideQuickDrawerOpen) return null;

  const current =
    filteredGuides.find((g) => g.id === selectedGuideId) ?? filteredGuides[0];

  const handleDownloadOriginal = async (doc: AttachmentMeta) => {
    const rec = await getFileRecord(doc.id).catch(() => null);
    if (!rec?.dataUrl) {
      showNotice('本地 IndexedDB 中未找到该原件内容', 'warning');
      return;
    }
    const a = document.createElement('a');
    a.href = rec.dataUrl;
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-scrim)] flex justify-start bg-black/35"
      onClick={() => setGuideQuickDrawerOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="侧边快速查阅工程流程与文档"
        className="flex h-full w-full max-w-2xl flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="快速查阅工程流程或离线 SOP 文档（不打断当前编辑）…"
              className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('guides');
                setInlineDoc(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                mode === 'guides'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              工程流程 ({filteredGuides.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('docs');
                setInlineDoc(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                mode === 'docs'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              离线文档 ({allOfflineDocs.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setGuideQuickDrawerOpen(false)}
            aria-label="关闭快速查阅"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Inline Live Document Preview Mode */}
        {inlineDoc ? (
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setInlineDoc(null)}
                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回流程与文档列表
              </button>
              <span className="text-[var(--text-muted)]">抽屉内离线直览</span>
            </div>
            <div className="flex-1 min-h-0">
              <OfflineFilePreviewPane
                attachment={inlineDoc}
                compact
                onExpandFullscreen={(att) => setPreviewAttachment(att)}
              />
            </div>
          </div>
        ) : mode === 'guides' ? (
          <div className="flex flex-1 min-h-0">
            {/* Guide list */}
            <div className="w-52 shrink-0 overflow-y-auto border-r border-[var(--border-hairline)] p-2 space-y-0.5 bg-[var(--bg-canvas)]/45">
              {filteredGuides.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGuideId(g.id)}
                  className={`block w-full rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    current?.id === g.id
                      ? 'bg-[var(--bg-active)] font-medium text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {g.title}
                </button>
              ))}
            </div>

            {/* Guide detail */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {current ? (
                <>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {current.title}
                    </h3>
                    <p className="mt-1 text-[var(--text-secondary)] leading-relaxed">
                      {current.purpose}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold text-[var(--text-primary)] mb-1">
                      开始前需要哪些输入
                    </h4>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      {current.inputsNeeded}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold text-[var(--text-primary)] mb-1">
                      关键执行步骤
                    </h4>
                    <ol className="list-decimal pl-4 space-y-1 text-[var(--text-secondary)] leading-relaxed">
                      {current.steps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <h4 className="font-semibold text-[var(--text-primary)] mb-1">
                      常见坑与工程检查项
                    </h4>
                    <ul className="space-y-1 text-[var(--text-secondary)] leading-relaxed">
                      {current.commonPitfalls.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </div>

                  {current.docs.length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="font-semibold text-[var(--text-primary)]">
                        关联离线参考文档
                      </h4>
                      <div className="space-y-1.5">
                        {current.docs.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                          >
                            <div className="min-w-0 flex items-center gap-1.5">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                              <span className="truncate font-medium text-[var(--text-primary)]">
                                {d.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setInlineDoc(d)}
                                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline whitespace-nowrap"
                              >
                                <Eye className="h-3 w-3" />
                                {d.pairedPdfId ? '直览 PDF' : '直览'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadOriginal(d)}
                                className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                              >
                                <Download className="h-3 w-3" />
                                下载
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[var(--text-muted)]">无匹配流程</p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
            {allOfflineDocs.length === 0 ? (
              <div className="py-12 text-center text-[var(--text-muted)] space-y-1">
                <p>暂无已挂载的离线参考文档。</p>
                <p>可在左侧「流程与指南」中挂载 SOP 原件与配套 PDF。</p>
              </div>
            ) : (
              allOfflineDocs.map(({ doc, sourceLabel }) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate">{doc.name}</span>
                    </div>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      {sourceLabel} · {(doc.size / 1024).toFixed(0)} KB
                      {doc.pairedPdfName ? ` · 配套 PDF：${doc.pairedPdfName}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInlineDoc(doc)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                    >
                      <Eye className="h-3 w-3" />
                      {doc.pairedPdfId ? '直览 PDF' : '直览'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOriginal(doc)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                    >
                      <Download className="h-3 w-3" />
                      原件
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
