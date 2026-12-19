import type { AttachmentMeta } from '../../types/schema';
import { Dialog } from './Dialog';
import { OfflineFilePreviewPane } from './OfflineFilePreviewPane';

interface AttachmentPreviewModalProps {
  attachment: AttachmentMeta | null;
  onClose: () => void;
}

export function AttachmentPreviewModal({ attachment, onClose }: AttachmentPreviewModalProps) {
  return (
    <Dialog
      open={Boolean(attachment)}
      onClose={onClose}
      title="离线文档全屏预览"
      size="xl"
      containerClassName="layer-preview items-center justify-center"
      panelClassName="h-dvh max-h-none! max-w-none! rounded-none!"
      closeLabel="关闭预览"
      closeText="关闭"
    >
      {attachment && <OfflineFilePreviewPane attachment={attachment} />}
    </Dialog>
  );
}
