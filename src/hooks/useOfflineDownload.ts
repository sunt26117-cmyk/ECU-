import { useCallback, useState } from 'react';
import { downloadOfflineWorkbenchHtml } from '../storage/backup';
import { useWorkspace } from '../store/useWorkspaceStore';

export function useOfflineDownload() {
  const { data, showNotice } = useWorkspace();
  const [downloading, setDownloading] = useState(false);

  const downloadOffline = useCallback(
    async (embedCurrentData = true) => {
      if (downloading) return;
      setDownloading(true);
      try {
        const { filename } = await downloadOfflineWorkbenchHtml(data, {
          embedCurrentData,
        });
        showNotice(`已开始下载离线单文件：${filename}（双击即可 100% 离线使用）`);
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : '离线单文件下载失败，请稍后重试',
          'error'
        );
      } finally {
        setDownloading(false);
      }
    },
    [data, downloading, showNotice]
  );

  return { downloading, downloadOffline };
}
