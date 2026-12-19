import { Dialog } from '../common/Dialog';
import React, { useEffect, useRef, useState } from 'react';
import { FilePlus2, FileText, Send, Trash2, Upload } from 'lucide-react';
import {
  getFileRecord,
  storeBrowserFile,
} from '../../storage/idbFiles';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { WorkItem } from '../../types/schema';
import { AutoResizeTextarea } from '../common/AutoResizeTextarea';

interface DrawerAttachmentsTabProps {
  item: WorkItem;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
}

export function DrawerAttachmentsTab({
  item,
  onUploadFiles,
}: DrawerAttachmentsTabProps) {
  const { updateWorkItem, setPreviewAttachment, showNotice, removeAttachment, isReadOnlyTab } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pairPdfInputRef = useRef<HTMLInputElement | null>(null);
  const [pairingAttId, setPairingAttId] = useState<string | null>(null);
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const imgAtts = item.attachments.filter((a) => a.type.startsWith('image/'));
    if (imgAtts.length === 0) {
      setThumbMap({});
      return;
    }
    Promise.all(
      imgAtts.map(async (att) => {
        const rec = await getFileRecord(att.id).catch(() => null);
        return rec?.dataUrl ? ([att.id, rec.dataUrl] as const) : null;
      })
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, string> = {};
      for (const p of pairs) {
        if (p) map[p[0]] = p[1];
      }
      setThumbMap(map);
    });
    return () => {
      active = false;
    };
  }, [item.id, item.attachments]);

  const [removingId, setRemovingId] = useState<string | null>(null);
  const removing = item.attachments.find(file => file.id === removingId);

  const handleBindPairedPdf = async (file: File | undefined) => {
    if (isReadOnlyTab || !file || !pairingAttId) return;
    try {
      const pdfMeta = await storeBrowserFile(file);
      updateWorkItem(item.id, {
        attachments: item.attachments.map((a) =>
          a.id === pairingAttId
            ? { ...a, pairedPdfId: pdfMeta.id, pairedPdfName: pdfMeta.name }
            : a
        ),
      });
      showNotice('已绑定配套 PDF，点击附件即可离线全屏预览并保留原件下载');
    } catch {
      showNotice('配套 PDF 保存失败', 'error');
    } finally {
      setPairingAttId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onUploadFiles(e.dataTransfer.files);
        }}
        className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-center"
      >
        <Upload className="mx-auto h-5 w-5 text-[var(--text-muted)] mb-1.5" />
        <p className="text-xs text-[var(--text-secondary)]">
          拖拽文件到此处，或直接按{' '}
          <kbd className="font-mono-num px-1 py-0.5 rounded bg-[var(--bg-subtle)]">
            Ctrl+V
          </kbd>{' '}
          粘贴邮件/示波器波形截图
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) onUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={pairPdfInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleBindPairedPdf(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={isReadOnlyTab}
          onClick={() => fileInputRef.current?.click()}
          className="mt-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          选择本地文件
        </button>
      </div>

      <Dialog open={!!removing && !isReadOnlyTab} onClose={() => setRemovingId(null)}
        title="移除附件？" size="sm" closeLabel="关闭移除确认">
        <div className="space-y-4 p-5 text-sm">
          <p className="break-all">移除「{removing?.name}」{removing?.pairedPdfId ? '和配套 PDF' : ''}后，未被其他记录引用的文件会从本地删除，无法撤销。</p>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={() => setRemovingId(null)}>取消</button>
            <button type="button" className="rounded bg-[var(--sem-red-solid)] px-3 py-2 text-[var(--on-accent)]"
              onClick={() => {
                if (removing) removeAttachment(item.id, removing.id);
                setRemovingId(null);
              }}>确认移除</button>
          </div>
        </div>
      </Dialog>
      {item.attachments.length === 0 ? (
        <p className="text-xs text-center text-[var(--text-muted)] py-3">
          暂无附件（离线存于本地 IndexedDB）
        </p>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)]">
          {item.attachments.map((att) => {
            const isImg = att.type.startsWith('image/');
            const isPdf = att.type === 'application/pdf' || /\.pdf$/i.test(att.name);
            const isOfficeOrBinary = !isImg && !isPdf && !att.type.startsWith('text/');
            return (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(att)}
                  className="flex items-center gap-2.5 min-w-0 text-left text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {isImg && thumbMap[att.id] ? (
                    <img
                      src={thumbMap[att.id]}
                      alt={att.name}
                      className="h-9 w-12 shrink-0 rounded border border-[var(--border-hairline)] object-cover"
                    />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{att.name}</div>
                    {att.pairedPdfName && (
                      <div className="truncate text-xs text-[var(--sem-green-text)]">
                        已配预览 PDF：{att.pairedPdfName}
                      </div>
                    )}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {isOfficeOrBinary && !isReadOnlyTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setPairingAttId(att.id);
                        pairPdfInputRef.current?.click();
                      }}
                      title="为 Office 原件挂载配套 PDF，支持纯离线全屏预览"
                      className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] whitespace-nowrap"
                    >
                      <FilePlus2 className="h-3 w-3" />
                      {att.pairedPdfId ? '换 PDF' : '配 PDF'}
                    </button>
                  )}
                  <span className="font-mono-num text-xs text-[var(--text-muted)]">
                    {(att.size / 1024).toFixed(0)}KB
                  </span>
                  <button
                    type="button"
                    disabled={isReadOnlyTab}
                    onClick={() => setRemovingId(att.id)}
                    aria-label={`移除附件 ${att.name}`}
                    className="text-[var(--text-muted)] hover:text-[var(--sem-red-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface DrawerLogsSectionProps {
  item: WorkItem;
}

export function DrawerLogsSection({ item }: DrawerLogsSectionProps) {
  const { addWorkItemLog } = useWorkspace();
  const [newLogText, setNewLogText] = useState('');

  const handleAppendLog = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newLogText.trim();
    if (!clean) return;
    addWorkItemLog(item.id, clean);
    setNewLogText('');
  };

  return (
    <section className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
      <h4 className="text-xs font-semibold text-[var(--text-primary)]">进展日志</h4>
      <form onSubmit={handleAppendLog} className="flex items-end gap-1.5">
        <AutoResizeTextarea
          rows={1}
          maxHeight={160}
          value={newLogText}
          onChange={(e) => setNewLogText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleAppendLog(e);
            }
          }}
          placeholder="追加一条进展记录，回车保存…"
          className="workbench-input flex-1"
        />
        <button
          type="submit"
          aria-label="追加进展"
          className="h-8 shrink-0 rounded-md bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
      {item.logs.length > 0 && (
        <div className="space-y-1.5">
          {item.logs.map((log) => (
            <div
              key={log.id}
              className="text-xs text-[var(--text-secondary)] flex items-baseline justify-between gap-2"
            >
              <span>· {log.text}</span>
              <span className="shrink-0 text-xs font-mono-num text-[var(--text-muted)]">
                {log.createdAt.slice(5, 16).replace('T', ' ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
