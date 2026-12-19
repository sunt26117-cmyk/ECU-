import { useEffect, useState } from 'react';
import { getFileRecord } from '../../../storage/idbFiles';
import type { AttachmentMeta } from '../../../types/schema';

export function isImage(file: AttachmentMeta) {
  return file.type?.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(file.name);
}

type Preview = {
  original?: string;
  image?: string;
  pdf?: string;
  text?: string;
  warning?: string;
};

async function readLocal(id: string) {
  const record = await getFileRecord(id);
  return record?.dataUrl?.startsWith('data:') ? record.dataUrl : undefined;
}

// Load only the active file and its optional PDF. Never fetch an imported remote URL.
export function useOfflineFile(file: AttachmentMeta) {
  const { id, pairedPdfId, name, type } = file;
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let objectUrl: string | undefined;
    setPreview(null);

    async function load(): Promise<Preview> {
      const original = await readLocal(id);
      if (signal.aborted) return {};
      if (original && isImage(file)) return { original, image: original };
      const isPdf = type === 'application/pdf' || /\.pdf$/i.test(name);
      let warning: string | undefined;
      try {
        const source = isPdf ? original : pairedPdfId ? await readLocal(pairedPdfId) : undefined;
        if (signal.aborted) return {};
        if (source) {
          const blob = await (await fetch(source, { signal })).blob();
          if (!(await blob.slice(0, 1024).text()).includes('%PDF-')) {
            return { original, warning: 'PDF 文件头无效，请检查本地文件或重新绑定配套 PDF。' };
          }
          if (signal.aborted) return {};
          objectUrl = URL.createObjectURL(blob.slice(0, blob.size, 'application/pdf'));
          return { original, pdf: objectUrl, warning: original ? undefined : '原件缺失，正在显示配套 PDF。' };
        }
        if (pairedPdfId) warning = '本地未找到配套 PDF，请重新绑定。';
        if (original && (type?.startsWith('text/') || /\.(txt|md|csv|json|log)$/i.test(name))) {
          const limit = 256 * 1024;
          const blob = await (await fetch(original, { signal })).blob();
          const text = await blob.slice(0, limit).text();
          if (blob.size > limit) warning = '仅显示前 256 KB，下载原件可查看完整内容。';
          return { original, text, warning };
        }
        return { original, warning };
      } catch {
        return { original, warning: '预览读取失败，请检查本地文件。' };
      }
    }

    load().then(
      result => { if (!signal.aborted) setPreview(result); },
      () => { if (!signal.aborted) setPreview({ warning: '无法读取 IndexedDB，请检查本地存储权限。' }); },
    );
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, pairedPdfId, name, type]);

  return preview;
}
