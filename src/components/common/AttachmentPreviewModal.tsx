import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { AttachmentMeta } from '../../types/schema';
import { OfflineFilePreviewPane } from './OfflineFilePreviewPane';

interface AttachmentPreviewModalProps {
  attachment: AttachmentMeta | null;
  onClose: () => void;
}

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: AttachmentPreviewModalProps) {
  useEffect(() => {
    if (!attachment) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [attachment, onClose]);

  if (!attachment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`预览附件 ${attachment.name}`}
        className="relative flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-modal)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2.5 bg-[var(--bg-canvas)]/70 shrink-0">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            离线文档全屏预览
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭预览"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
            关闭
          </button>
        </div>

        <div className="flex-1 min-h-0">
          <OfflineFilePreviewPane attachment={attachment} />
        </div>
      </div>
    </div>
  );
}
