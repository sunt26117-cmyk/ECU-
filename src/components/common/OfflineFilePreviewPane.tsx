import React, { useEffect, useState } from 'react';
import { Download, FileText, Maximize2 } from 'lucide-react';
import { getFileRecord, type StoredFileRecord } from '../../storage/idbFiles';
import type { AttachmentMeta } from '../../types/schema';

interface OfflineFilePreviewPaneProps {
  attachment: AttachmentMeta | null;
  compact?: boolean;
  onExpandFullscreen?: (attachment: AttachmentMeta) => void;
  emptyHint?: string;
}

export function OfflineFilePreviewPane({
  attachment,
  compact = false,
  onExpandFullscreen,
  emptyHint = '点击左侧参考文档即可在此离线预览 PDF、波形截图或文本说明。',
}: OfflineFilePreviewPaneProps) {
  const [record, setRecord] = useState<StoredFileRecord | null>(null);
  const [pairedPdfRecord, setPairedPdfRecord] = useState<StoredFileRecord | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!attachment) {
      setRecord(null);
      setPairedPdfRecord(null);
      setTextContent(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setRecord(null);
    setPairedPdfRecord(null);
    setTextContent(null);

    const load = async () => {
      try {
        const rec = await getFileRecord(attachment.id);
        if (!active) return;
        setRecord(rec);
        if (attachment.pairedPdfId) {
          const pdfRec = await getFileRecord(attachment.pairedPdfId);
          if (active) setPairedPdfRecord(pdfRec);
        }
        if (
          rec?.dataUrl &&
          (attachment.type.startsWith('text/') ||
            /\.(txt|md|csv|json|log)$/i.test(attachment.name))
        ) {
          const base64 = rec.dataUrl.split(',')[1];
          if (base64) {
            const binary = atob(base64);
            const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
            const decoded = new TextDecoder('utf-8').decode(bytes);
            if (active) setTextContent(decoded);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [attachment]);

  if (!attachment) {
    return (
      <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-6 text-center text-xs text-[var(--text-muted)] space-y-2">
        <FileText className="h-8 w-8 opacity-45" />
        <p className="max-w-[240px] leading-relaxed">{emptyHint}</p>
      </div>
    );
  }

  const isImage =
    attachment.type.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment.name);
  const isPdf =
    attachment.type === 'application/pdf' || /\.pdf$/i.test(attachment.name);
  const activePdfUrl = isPdf ? record?.dataUrl : pairedPdfRecord?.dataUrl;

  const handleDownload = () => {
    if (!record?.dataUrl) return;
    const a = document.createElement('a');
    a.href = record.dataUrl;
    a.download = attachment.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className={`flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0 ${
          compact ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {attachment.name}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] font-mono-num truncate">
            {(attachment.size / 1024).toFixed(1)} KB
            {attachment.pairedPdfName ? ` · 配套 PDF：${attachment.pairedPdfName}` : ' · 离线本地预览'}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {record?.dataUrl && (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              下载原件
            </button>
          )}
          {onExpandFullscreen && (
            <button
              type="button"
              onClick={() => onExpandFullscreen(attachment)}
              aria-label="全屏预览文档"
              title="放大全屏预览"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              全屏
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-[var(--bg-canvas)] p-3 flex items-center justify-center min-h-[240px]">
        {loading ? (
          <p className="text-xs text-[var(--text-muted)]">正在从本地 IndexedDB 读取…</p>
        ) : !record && !pairedPdfRecord ? (
          <div className="text-center max-w-xs space-y-1.5">
            <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              本地 IndexedDB 中未找到该文件内容（可能仅导入了索引或尚未上传原件）。
            </p>
          </div>
        ) : isImage && record?.dataUrl ? (
          <img
            src={record.dataUrl}
            alt={attachment.name}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        ) : activePdfUrl ? (
          <iframe
            title={attachment.name}
            src={activePdfUrl}
            className="h-full min-h-[340px] w-full rounded-lg border border-[var(--border-hairline)] bg-white"
          />
        ) : textContent !== null ? (
          <pre className="h-full w-full overflow-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-xs font-mono leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
            {textContent}
          </pre>
        ) : (
          <div className="text-center max-w-xs space-y-2">
            <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              该格式不支持浏览器直接渲染；可点击「下载原件」用本地软件打开，或在中间栏为该文件「绑定配套 PDF」实现离线直览。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
