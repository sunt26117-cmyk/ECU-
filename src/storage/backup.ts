import type { WorkspaceBackupV26, WorkspaceData } from '../types/schema';
import { serializeWorkItemsToCsv } from '../engines/csvCodec';
import { generateWorkItemsIcs } from '../engines/icsCodec';
import { getAllFileRecords, saveFileRecord } from './idbFiles';

function formatBackupTimestamp(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}_${hh}${mi}`;
}

export function triggerFileDownload(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportFullBackupJson(data: WorkspaceData): Promise<{
  filename: string;
  payload: WorkspaceBackupV26;
  attachmentCount: number;
}> {
  const files = await getAllFileRecords();
  const attachmentsData: WorkspaceBackupV26['attachmentsData'] = {};
  for (const f of files) {
    attachmentsData[f.id] = {
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      dataUrl: f.dataUrl,
    };
  }
  const payload: WorkspaceBackupV26 = {
    ...data,
    exportedAt: new Date().toISOString(),
    attachmentsData,
  };
  const filename = `ECU_V26_backup_${formatBackupTimestamp()}.json`;
  const serialized = JSON.stringify(payload, null, 2);
  triggerFileDownload(filename, serialized);
  return { filename, payload, attachmentCount: files.length };
}

export function exportPreMigrationSnapshot(rawSnapshot: Record<string, unknown>): string {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const filename = `ECU_pre_migration_backup_${stamp}.json`;
  triggerFileDownload(filename, JSON.stringify(rawSnapshot, null, 2));
  return filename;
}

export async function restoreAttachmentsFromBackup(backup: WorkspaceBackupV26): Promise<number> {
  if (!backup.attachmentsData) return 0;
  let restored = 0;
  for (const rec of Object.values(backup.attachmentsData)) {
    try {
      await saveFileRecord({
        id: rec.id,
        name: rec.name,
        type: rec.type,
        size: rec.size,
        dataUrl: rec.dataUrl,
        createdAt: new Date().toISOString(),
      });
      restored++;
    } catch {
      // Ignore individual attachment write failure so core data still restores
    }
  }
  return restored;
}

export function exportWorkItemsCsv(data: WorkspaceData): string {
  const csv = serializeWorkItemsToCsv(data.workItems);
  const filename = `ECU_V26_workitems_${formatBackupTimestamp()}.csv`;
  triggerFileDownload(filename, csv, 'text/csv;charset=utf-8');
  return filename;
}

export function exportWorkItemsIcsFile(data: WorkspaceData): {
  filename: string;
  eventCount: number;
} {
  const { ics, eventCount } = generateWorkItemsIcs(data.workItems);
  const filename = `ECU_V26_calendar_${formatBackupTimestamp()}.ics`;
  triggerFileDownload(filename, ics, 'text/calendar;charset=utf-8');
  return { filename, eventCount };
}

// File System Access API (Chrome/Edge enhancement)
interface DirectoryHandleLike {
  name: string;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

let boundDirHandle: DirectoryHandleLike | null = null;

export function supportsDirectoryBackup(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function pickBackupDirectory(): Promise<string | null> {
  if (!supportsDirectoryBackup()) return null;
  const picker = (window as unknown as { showDirectoryPicker: () => Promise<DirectoryHandleLike> })
    .showDirectoryPicker;
  const handle = await picker();
  boundDirHandle = handle;
  return handle.name;
}

export async function syncBackupToBoundDirectory(data: WorkspaceData): Promise<string> {
  if (!boundDirHandle) {
    throw new Error('请先绑定本地备份目录');
  }
  const files = await getAllFileRecords();
  const attachmentsData: WorkspaceBackupV26['attachmentsData'] = {};
  for (const f of files) {
    attachmentsData[f.id] = {
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      dataUrl: f.dataUrl,
    };
  }
  const payload: WorkspaceBackupV26 = {
    ...data,
    exportedAt: new Date().toISOString(),
    attachmentsData,
  };
  const filename = `ECU_V26_backup_${formatBackupTimestamp()}.json`;
  const fileHandle = await boundDirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();
  return filename;
}

export function isBackupOverdue(lastBackupAt?: string, days = 7): boolean {
  if (!lastBackupAt) return true;
  const ts = new Date(lastBackupAt).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > days * 24 * 60 * 60 * 1000;
}

export const OFFLINE_HTML_FILENAME = 'ECU_硬件工程工作台_V26_离线单文件.html';
export const OFFLINE_HTML_URL = './downloads/ECU_硬件工程工作台_V26_离线单文件.html';
export const OFFLINE_HTML_TEMPLATE_URL = './downloads/ecu-v26-offline-bundle.txt';

function serializeForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Safely injects (or replaces) the preload data script inside `<head>` ONLY.
 * CRITICAL: Never run `<script>` regexes across `<body>`, because the inlined
 * `bundle.js` contains this very module's source code and a full-document
 * `<script>...<\/script>` regex would truncate the second half of `bundle.js`.
 */
export function injectPreloadIntoHtml(baseHtml: string, data?: WorkspaceData): string {
  const headCloseIdx = baseHtml.indexOf('</head>');
  const openPreloadTag = '<' + 'script id="ecu-v26-preload">';
  const closeScriptTag = '</' + 'script>';
  const preloadRe = new RegExp(
    '<' + 'script\\s+id=["\']ecu-v26-preload["\'][^>]*>[\\s\\S]*?' + closeScriptTag + '\\s*',
    'gi'
  );
  const proxyIframeRe = new RegExp(
    '<' + 'script\\b[^>]*_aistudio[^>]*>[\\s\\S]*?' + closeScriptTag + '\\s*',
    'gi'
  );

  const scriptTag = data
    ? `${openPreloadTag}window.__ECU_V26_PRELOAD__=${serializeForInlineScript(
        data
      )};${closeScriptTag}\n`
    : '';

  if (headCloseIdx !== -1) {
    const cleanHead = baseHtml
      .slice(0, headCloseIdx)
      .replace(preloadRe, '')
      .replace(proxyIframeRe, '');
    const rest = baseHtml.slice(headCloseIdx);
    return `${cleanHead}${scriptTag}${rest}`;
  }

  return `${scriptTag}${baseHtml}`;
}

export async function downloadOfflineWorkbenchHtml(
  data: WorkspaceData,
  options: { embedCurrentData?: boolean } = {}
): Promise<{ filename: string }> {
  const { embedCurrentData = true } = options;
  let baseHtml = '';

  const isLocalFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  if (isLocalFile) {
    // Already running as standalone offline HTML: clone clean shell from current DOM
    const docClone = document.documentElement.cloneNode(true) as HTMLElement;
    const rootEl = docClone.querySelector('#root');
    if (rootEl) rootEl.innerHTML = '';
    const existingPreload = docClone.querySelector('#ecu-v26-preload');
    if (existingPreload) existingPreload.remove();
    docClone.querySelectorAll('script[src*="_aistudio"]').forEach((el) => el.remove());
    baseHtml = `<!doctype html>\n${docClone.outerHTML}`;
  } else {
    // Prefer .txt template URL so preview reverse proxies serving text/html never inject _aistudio-iframe.js
    let text = '';
    const templateResp = await fetch(OFFLINE_HTML_TEMPLATE_URL, { cache: 'no-store' }).catch(
      () => null
    );
    if (templateResp && templateResp.ok) {
      text = await templateResp.text();
    }
    if (!text.includes('id="root"')) {
      const htmlResp = await fetch(OFFLINE_HTML_URL, { cache: 'no-store' });
      if (!htmlResp.ok) {
        throw new Error(`离线安装包暂不可用（HTTP ${htmlResp.status}）`);
      }
      text = await htmlResp.text();
    }
    if (!text.includes('id="root"')) {
      throw new Error('离线安装包校验失败，请重试');
    }
    baseHtml = text;
  }

  const finalHtml = injectPreloadIntoHtml(
    baseHtml,
    embedCurrentData ? data : undefined
  );

  const filename = embedCurrentData
    ? OFFLINE_HTML_FILENAME
    : 'ECU_硬件工程工作台_V26_纯净离线版.html';

  triggerFileDownload(filename, finalHtml, 'text/html;charset=utf-8');
  return { filename };
}

