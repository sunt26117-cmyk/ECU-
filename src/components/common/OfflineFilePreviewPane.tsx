import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Maximize2 } from 'lucide-react';
import { useWorkspace } from '../../store/useWorkspaceStore';
import type { AttachmentMeta } from '../../types/schema';
import { ImageViewer } from './preview/ImageViewer';
import { isImage, useOfflineFile } from './preview/useOfflineFile';

interface OfflineFilePreviewPaneProps {
  attachment: AttachmentMeta | null;
  compact?: boolean;
  onExpandFullscreen?: (attachment: AttachmentMeta) => void;
  emptyHint?: string;
}

export function OfflineFilePreviewPane({
  attachment,
  emptyHint = '点击左侧参考文档即可在此离线预览 PDF、波形截图或文本说明。',
  ...props
}: OfflineFilePreviewPaneProps) {
  if (!attachment) return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[var(--text-muted)]">
      <FileText size={32} /><p>{emptyHint}</p>
    </div>
  );
  return <Gallery key={attachment.id} attachment={attachment} {...props} />;
}

const button = 'inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-[var(--border-control)] bg-[var(--bg-surface)] px-2 hover:bg-[var(--bg-hover)]';

function Gallery({ attachment, ...props }: OfflineFilePreviewPaneProps & { attachment: AttachmentMeta }) {
  const { data } = useWorkspace();
  const [selected, setSelected] = useState(attachment.id);
  const { group, images } = useMemo(() => {
    const groups = [
      ...data.workItems.map(item => item.attachments),
      ...data.decisions.map(item => item.attachments),
      ...data.sceneGuides.map(guide => guide.docs),
      ...(data.guideRuns ?? []).map(run => run.snapshot.docs),
    ];
    const group = groups.find(files => files?.some(file => file.id === attachment.id)) ?? [attachment];
    const images = new Map<string, AttachmentMeta>();
    for (const files of [group, ...groups]) {
      for (const file of files ?? []) {
        if (isImage(file) && !images.has(file.id)) images.set(file.id, file);
      }
    }
    return { group, images: [...images.values()] };
  }, [data, attachment]);
  const siblings = isImage(attachment) ? group.filter(isImage) : group;
  const file = siblings.find(item => item.id === selected) ?? attachment;
  const index = siblings.indexOf(file);
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)]">
      <FileContent key={file.id} file={file} {...props}
        alternatives={images.filter(item => item.id !== file.id)}
        navigation={siblings.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button type="button" className={button} aria-label="上一个附件" onClick={() => setSelected(siblings[(index + siblings.length - 1) % siblings.length].id)}><ChevronLeft size={14} /></button>
            <span className="tabular-nums">{index + 1} / {siblings.length}</span>
            <button type="button" className={button} aria-label="下一个附件" onClick={() => setSelected(siblings[(index + 1) % siblings.length].id)}><ChevronRight size={14} /></button>
          </div>
        )}
      />
    </div>
  );
}

function FileContent({ file, alternatives, navigation, compact, onExpandFullscreen }: {
  file: AttachmentMeta;
  alternatives: AttachmentMeta[];
  navigation: React.ReactNode;
} & Pick<OfflineFilePreviewPaneProps, 'compact' | 'onExpandFullscreen'>) {
  const preview = useOfflineFile(file);
  return (
    <>
      <div className={`flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] ${compact ? 'px-3 py-2' : 'px-5 py-2.5'}`}>
        <div className="min-w-0 flex-[1_1_140px]" title={file.name}>
          <div className="truncate font-semibold">{file.name}</div>
          <div className="truncate text-[var(--text-muted)]">
            {file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : (file.size / 1024).toFixed(1) + ' KB'}
            {file.pairedPdfName ? ` · 配套 PDF：${file.pairedPdfName}` : ' · 离线本地预览'}
          </div>
        </div>
        {navigation}
        {preview?.original && <a className={button} href={preview.original} download={file.name}><Download size={14} />下载原件</a>}
        {preview?.pdf && file.pairedPdfId && <a className={button} href={preview.pdf} download={file.pairedPdfName || '配套.pdf'}>下载配套 PDF</a>}
        {onExpandFullscreen && (
          <button type="button" className={button} aria-label="全屏预览文档" onClick={() => onExpandFullscreen(file)}>
            <Maximize2 size={14} />全屏
          </button>
        )}
      </div>
      {preview?.warning && <p role="status" className="p-2 text-center">{preview.warning}</p>}
      {!preview ? <p className="m-auto">正在从本地 IndexedDB 读取…</p>
        : preview.image ? <ImageViewer file={file} source={preview.image} alternatives={alternatives} />
        : preview.pdf ? <iframe title={file.name} src={preview.pdf} className="min-h-0 w-full flex-1 bg-white" />
        : preview.text !== undefined ? <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all p-4 font-mono leading-relaxed">{preview.text}</pre>
        : <p className="m-auto max-w-xs p-4 text-center leading-relaxed text-[var(--text-secondary)]">
          {preview.original ? '可下载原件用本地软件打开，或绑定配套 PDF 进行离线预览。' : '本地 IndexedDB 中未找到文件内容，请导入含附件的备份或重新上传原件。'}
        </p>}
    </>
  );
}
