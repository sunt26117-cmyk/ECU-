import React from 'react';
import type { AttachmentMeta } from '../../types/schema';
import { Dialog } from './Dialog';
import { OfflineFilePreviewPane } from './OfflineFilePreviewPane';

interface AttachmentPreviewModalProps {
  attachment: AttachmentMeta | null;
  onClose: () => void;
}

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: AttachmentPreviewModalProps) {
  return (
    <Dialog
      open={Boolean(attachment)}
      onClose={onClose}
      title={attachment ? `离线文档全屏预览 · ${attachment.name}` : '离线文档全屏预览'}
      size="xl"
      panelClassName="h-[88vh]"
      closeLabel="关闭预览"
      closeText="关闭"
    >
      <div className="flex-1 min-h-0">
        {attachment && <OfflineFilePreviewPane attachment={attachment} />}
      </div>
    </Dialog>
  );
}
